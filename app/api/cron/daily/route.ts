import { NextRequest } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/report";
import { isMissingColumnError } from "@/lib/db-errors";
import { fetchAllRows } from "@/lib/db-pages";
import {
  sendEmail,
  sendBatch,
  emailLayout,
  getOwnerContact,
} from "@/lib/email";
import {
  buildCampaignAudience,
  buildCampaignPayloads,
  escapeHtml,
  DAILY_CHUNK,
} from "@/lib/campaigns";
import { unsubToken } from "@/lib/unsub";
import { isAlmostNudgeEligible, isInactiveNudgeEligible } from "@/lib/reengage";
import { recapDeltaLabel, parseRecapRows } from "@/lib/recap";
import {
  isReviewInviteEligible,
  isLeadReviewInviteEligible,
} from "@/lib/review-invite";
import {
  isConvertNudgeEligible,
  CONVERT_MIN_AGE_DAYS,
  CONVERT_MAX_AGE_DAYS,
} from "@/lib/convert-nudge";
import { hardenExternalUrl } from "@/lib/wheel";
import { enqueueEmail, drainEmailQueue } from "@/lib/email-queue";
import { mapLimit } from "@/lib/async";
import { setSystemState } from "@/lib/health";
import { sendPushToClients } from "@/lib/push";
import { generateCode, labelIsLosing } from "@/lib/draw";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const SITE = "https://kado-app.fr";

/**
 * Tâche quotidienne (cron Vercel, 8h UTC) :
 * 1. Relance les essais qui se terminent dans ≤ 3 jours (une seule fois).
 * 2. Le lundi : récap hebdomadaire d'activité aux commerçants actifs.
 */
export async function GET(req: NextRequest) {
  // Vercel ajoute automatiquement "Authorization: Bearer <CRON_SECRET>"
  // quand la variable d'environnement CRON_SECRET est définie.
  // Sécurité : le secret est EXIGÉ. Sans lui (ou avec un en-tête invalide) on
  // refuse — sinon un endpoint oublié laisserait n'importe qui déclencher les
  // envois d'e-mails et le tirage au sort. CRON_SECRET doit être défini côté
  // Vercel (Settings → Environment Variables) pour que le cron s'exécute.
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const db = getAdminClient();
  const cronStartedAt = Date.now();
  const out = {
    reminders: 0,
    birthdays: 0,
    campaigns: 0,
    recaps: 0,
    draws: 0,
    consentPurged: 0,
    rateLimitBucketsDeleted: 0,
    playPassesDeleted: 0,
    customerDataPurged: null as Record<string, number> | null,
    reengageAlmost: 0,
    reengageInactive: 0,
    reviewInvites: 0,
    reviewInvitesLeads: 0,
    convertNudges: 0,
    emailsSent: 0,
    errors: [] as string[],
  };

  // Les clés de limitation contiennent l'IP utilisée pour protéger les routes
  // publiques. Les fenêtres durent 60 s; supprimer les compteurs inactifs de
  // plus de 48 h limite la conservation de cette donnée technique.
  try {
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { count, error } = await db
      .from("rate_limits")
      .delete({ count: "exact" })
      .lt("window_start", cutoff);
    if (error) throw error;
    out.rateLimitBucketsDeleted = count ?? 0;
  } catch (e) {
    reportError(e, { where: "cron/daily", phase: "rate_limit_cleanup" });
    out.errors.push("rate_limit_cleanup");
  }

  // Nettoyage de fin de vie des éventuels anciens codes déjà émis avant le
  // retrait de cette fonctionnalité. Aucun nouveau code n'est créé.
  try {
    const { count, error } = await db
      .from("play_passes")
      .delete({ count: "exact" })
      .lt("expires_at", new Date().toISOString());
    if (error && !isMissingColumnError(error)) throw error;
    out.playPassesDeleted = count ?? 0;
  } catch (e) {
    reportError(e, { where: "cron/daily", phase: "legacy_play_pass_cleanup" });
    out.errors.push("legacy_play_pass_cleanup");
  }

  // Rétention bornée des données clients et nettoyage des données d'e-mails.
  try {
    const { data, error } = await db.rpc("purge_expired_customer_data");
    if (error) throw error;
    out.customerDataPurged = data;
  } catch (e) {
    reportError(e, { where: "cron/daily", phase: "customer_data_retention" });
    out.errors.push("customer_data_retention");
  }

  // Les offres passent obligatoirement par la file : le drain vérifie le
  // consentement juste avant l'envoi. Ne pas contourner ce contrôle si la file
  // est indisponible ou si sa migration n'a pas été appliquée.
  const queueOrSend = async (e: {
    to: string;
    subject: string;
    html: string;
    fromName?: string;
    marketing?: boolean;
    businessId?: string | null;
  }): Promise<boolean> => {
    if (await enqueueEmail(db, e)) return true;
    throw new Error("email_queue_enqueue_failed");
  };

  // Mémorise un envoi. Un échec est remonté : le même e-mail repartirait demain.
  const markSent = async (table: string, column: string, id: string) => {
    const { error } = await db
      .from(table)
      .update({ [column]: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      reportError(error, { where: "cron/daily.mark", table, column, id });
      out.errors.push(`mark ${table}.${column}: ${error.message}`);
    }
  };

  // ── 1. Relance fin d'essai (J-3) ────────────────────────────────
  try {
    const now = Date.now();
    const { data: trials, error } = await db
      .from("businesses")
      .select("id, name, subscription_ends_at, trial_reminder_sent_at")
      .eq("subscription_status", "trial")
      .is("stripe_subscription_id", null)
      .gt("subscription_ends_at", new Date(now).toISOString())
      .lte("subscription_ends_at", new Date(now + 3 * 864e5).toISOString());
    if (error) throw new Error(error.message);

    // Envois parallélisés (concurrence bornée) pour tenir dans maxDuration.
    await mapLimit(trials ?? [], 5, async (biz) => {
      if (biz.trial_reminder_sent_at) return;
      const { email, businessName } = await getOwnerContact(db, biz.id);
      if (!email) return;

      const daysLeft = Math.max(
        1,
        Math.ceil(
          (new Date(biz.subscription_ends_at).getTime() - now) / 864e5
        )
      );
      const res = await sendEmail({
        to: email,
        subject: `Votre essai gratuit se termine dans ${daysLeft} jour${daysLeft > 1 ? "s" : ""}`,
        html: emailLayout({
          preview: "Gardez votre roue et votre carte de fidélité actives.",
          heading: `Plus que ${daysLeft} jour${daysLeft > 1 ? "s" : ""} d'essai !`,
          emoji: "⏳",
          bodyHtml: `Bonjour,<br><br>Votre essai gratuit de Kado${
            businessName ? ` pour <b>${businessName}</b>` : ""
          } se termine bientôt. Après cette date, votre page de jeu et votre carte de fidélité seront désactivées.<br><br>Pour continuer sans interruption, choisissez votre formule&nbsp;: <b>Jeux 19&nbsp;€</b>, <b>Fidélité 19&nbsp;€</b> ou <b>Complet 44&nbsp;€</b> par mois, sans engagement.<br><br><a href="${SITE}/dashboard/billing" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Choisir ma formule</a>`,
          footnote:
            "Résiliable à tout moment en un clic. Une question ? Répondez à cet e-mail.",
        }),
      });
      if (res.ok) {
        await markSent("businesses", "trial_reminder_sent_at", biz.id);
        out.reminders++;
      }
    });
  } catch (e: any) {
    out.errors.push(`reminders: ${e?.message ?? "error"}`);
  }

  // ── 2. Anniversaires du jour ────────────────────────────────────
  try {
    const today = new Date();
    const day = today.getUTCDate();
    const month = today.getUTCMonth() + 1;
    const { data: cards, error } = await db
      .from("loyalty_cards")
      .select("id, email, business_id, birthday_sent_at, unsubscribed_at")
      .eq("birthday_day", day)
      .eq("birthday_month", month);
    if (error) throw new Error(error.message);

    if (cards && cards.length > 0) {
      const bizIds = [...new Set(cards.map((c) => c.business_id))];
      const [{ data: cfgs, error: cfgsError }, { data: bizs, error: bizsError }] = await Promise.all([
        db
          .from("wheel_configs")
          .select("business_id, birthday_enabled, birthday_reward")
          .in("business_id", bizIds),
        db.from("businesses").select("id, name, status").in("id", bizIds),
      ]);
      if (cfgsError || bizsError) throw cfgsError ?? bizsError;
      const cfgBy = new Map((cfgs ?? []).map((c: any) => [c.business_id, c]));
      const bizBy = new Map((bizs ?? []).map((b: any) => [b.id, b]));
      const yearAgo = Date.now() - 300 * 864e5; // marge : 1 envoi max / ~an

      await mapLimit(cards, 5, async (c) => {
        const cfg: any = cfgBy.get(c.business_id);
        const biz: any = bizBy.get(c.business_id);
        if (!cfg?.birthday_enabled || !biz || biz.status !== "active") return;
        if (c.unsubscribed_at) return;
        if (
          c.birthday_sent_at &&
          new Date(c.birthday_sent_at).getTime() > yearAgo
        )
          return;

        const unsub = `${SITE}/api/unsubscribe?b=${c.business_id}&e=${encodeURIComponent(
          Buffer.from(c.email).toString("base64url")
        )}&t=${unsubToken(c.business_id, c.email)}`;
        const ok = await queueOrSend({
          businessId: c.business_id,
          to: c.email,
          subject: `Joyeux anniversaire de la part de ${biz.name} ! 🎂`,
          fromName: `${biz.name} via Kado`,
          marketing: true,
          html: emailLayout({
            preview: "Une surprise vous attend.",
            heading: "Joyeux anniversaire ! 🎂",
            emoji: "🎉",
            bodyHtml: `Toute l'équipe de <b>${biz.name}</b> vous souhaite un très joyeux anniversaire !<br><br>Pour l'occasion&nbsp;: <b>${
              cfg.birthday_reward || "une surprise offerte"
            }</b>.<br><br>Montrez simplement cet e-mail en caisse lors de votre prochaine visite. À très vite !`,
            footnote: `Offre liée à votre carte de fidélité, valable une fois. <a href="${unsub}" style="color:#9a94b4;">Ne plus recevoir ces e-mails</a>`,
          }),
        });
        if (ok) {
          await markSent("loyalty_cards", "birthday_sent_at", c.id);
          out.birthdays++;
        }
      });
    }
  } catch (e: any) {
    out.errors.push(`birthdays: ${e?.message ?? "error"}`);
  }

  // ── 2b. Relance fidélité « plus qu'un tampon » ──────────────────
  // Commerces AYANT ACTIVÉ la relance : on repère les cartes à `objectif - 1`
  // et on envoie un rappel (une fois par cycle, cf. isAlmostNudgeEligible).
  try {
    const { data: rcfgs, error: rcErr } = await db
      .from("wheel_configs")
      .select("business_id, loyalty_goal, loyalty_reward, loyalty_reward_emoji")
      .eq("reengage_almost", true)
      .eq("loyalty_enabled", true);
    if (rcErr) {
      // Colonne 0056 absente → fonctionnalité pas encore déployée : on ignore.
      if (!isMissingColumnError(rcErr)) {
        out.errors.push(`reengage_almost: ${rcErr.message}`);
      }
    } else if ((rcfgs ?? []).length) {
      const ids = [...new Set((rcfgs as any[]).map((c) => c.business_id))];
      const { data: bizs, error: bizsError } = await db
        .from("businesses")
        .select("id, name, status")
        .in("id", ids);
      if (bizsError) throw bizsError;
      const bizBy = new Map((bizs ?? []).map((b: any) => [b.id, b]));

      for (const cfg of rcfgs as any[]) {
        const biz: any = bizBy.get(cfg.business_id);
        if (!biz || biz.status !== "active") continue;
        const goal = Number(cfg.loyalty_goal) || 0;
        if (goal < 2) continue;

        const { data: cards, error: cardsError } = await db
          .from("loyalty_cards")
          .select(
            "id, email, stamps, reward_ready, marketing_ok, unsubscribed_at, last_stamp_at, nudge_almost_at"
          )
          .eq("business_id", cfg.business_id)
          .eq("stamps", goal - 1)
          .eq("reward_ready", false)
          .eq("marketing_ok", true)
          .is("unsubscribed_at", null);
        if (cardsError) throw cardsError;

        const eligible = (cards ?? []).filter((c: any) =>
          isAlmostNudgeEligible(c, goal)
        );
        const reward = escapeHtml(
          (cfg.loyalty_reward || "votre récompense").toString()
        );
        const emoji = escapeHtml((cfg.loyalty_reward_emoji || "🎁").toString());
        const shop = escapeHtml(biz.name || "votre commerce");

        await mapLimit(eligible, 5, async (c: any) => {
          const unsub = `${SITE}/api/unsubscribe?b=${cfg.business_id}&e=${encodeURIComponent(
            Buffer.from(c.email).toString("base64url")
          )}&t=${unsubToken(cfg.business_id, c.email)}`;
          const ok = await queueOrSend({
            businessId: cfg.business_id,
            to: c.email,
            subject: `Plus qu'un tampon chez ${biz.name} ! ${cfg.loyalty_reward_emoji || "🎁"}`,
            fromName: `${biz.name} via Kado`,
            marketing: true,
            html: emailLayout({
              preview: "Il ne vous manque qu'un seul tampon !",
              heading: "Plus qu'un tampon ! 🎯",
              emoji: cfg.loyalty_reward_emoji || "🎁",
              bodyHtml: `Bonne nouvelle : il ne vous manque plus qu'<b>un seul tampon</b> chez <b>${shop}</b> pour débloquer <b>${emoji} ${reward}</b>.<br><br>Passez nous voir lors de votre prochaine visite pour compléter votre carte&nbsp;!`,
              footnote: `Message lié à votre carte de fidélité. <a href="${unsub}" style="color:#9a94b4;">Ne plus recevoir ces e-mails</a>`,
            }),
          });
          if (ok) {
            await markSent("loyalty_cards", "nudge_almost_at", c.id);
            out.reengageAlmost++;
          }
        });
      }
    }
  } catch (e: any) {
    out.errors.push(`reengage_almost: ${e?.message ?? "error"}`);
  }

  // ── 2c. Relance fidélité « client inactif » ─────────────────────
  // Commerces ayant activé la relance : cartes dont le dernier tampon est plus
  // ancien que le délai configuré → un rappel « revenez ! » (une fois par
  // période d'inactivité, cf. isInactiveNudgeEligible).
  const REENGAGE_MAX_PER_RUN = 200; // garde-fou anti-rafale (le reste part J+1)
  try {
    const { data: icfgs, error: icErr } = await db
      .from("wheel_configs")
      .select("business_id, reengage_inactive_days")
      .eq("reengage_inactive", true)
      .eq("loyalty_enabled", true);
    if (icErr) {
      if (!isMissingColumnError(icErr)) {
        out.errors.push(`reengage_inactive: ${icErr.message}`);
      }
    } else if ((icfgs ?? []).length) {
      const ids = [...new Set((icfgs as any[]).map((c) => c.business_id))];
      const { data: bizs, error: bizsError } = await db
        .from("businesses")
        .select("id, name, status")
        .in("id", ids);
      if (bizsError) throw bizsError;
      const bizBy = new Map((bizs ?? []).map((b: any) => [b.id, b]));
      const now = Date.now();

      for (const cfg of icfgs as any[]) {
        const biz: any = bizBy.get(cfg.business_id);
        if (!biz || biz.status !== "active") continue;
        const days = Math.min(
          180,
          Math.max(7, Number(cfg.reengage_inactive_days) || 30)
        );
        const cutoffMs = now - days * 864e5;
        const cutoffIso = new Date(cutoffMs).toISOString();

        const { data: cards, error: cardsError } = await db
          .from("loyalty_cards")
          .select(
            "id, email, stamps, marketing_ok, unsubscribed_at, last_stamp_at, nudge_inactive_at"
          )
          .eq("business_id", cfg.business_id)
          .eq("marketing_ok", true)
          .is("unsubscribed_at", null)
          .gt("stamps", 0)
          .lt("last_stamp_at", cutoffIso);
        if (cardsError) throw cardsError;

        const eligible = (cards ?? [])
          .filter((c: any) => isInactiveNudgeEligible(c, cutoffMs))
          .slice(0, REENGAGE_MAX_PER_RUN);
        const shop = escapeHtml(biz.name || "votre commerce");

        await mapLimit(eligible, 5, async (c: any) => {
          const unsub = `${SITE}/api/unsubscribe?b=${cfg.business_id}&e=${encodeURIComponent(
            Buffer.from(c.email).toString("base64url")
          )}&t=${unsubToken(cfg.business_id, c.email)}`;
          const ok = await queueOrSend({
            businessId: cfg.business_id,
            to: c.email,
            subject: `On ne vous a pas vu·e chez ${biz.name} !`,
            fromName: `${biz.name} via Kado`,
            marketing: true,
            html: emailLayout({
              preview: "Votre carte de fidélité vous attend.",
              heading: "Vous nous manquez ! 👋",
              emoji: "🎟️",
              bodyHtml: `Cela fait un moment qu'on ne vous a pas vu·e chez <b>${shop}</b>. Votre carte de fidélité vous attend&nbsp;: repassez quand vous voulez pour continuer à cumuler des tampons et débloquer votre récompense&nbsp;!`,
              footnote: `Message lié à votre carte de fidélité. <a href="${unsub}" style="color:#9a94b4;">Ne plus recevoir ces e-mails</a>`,
            }),
          });
          if (ok) {
            await markSent("loyalty_cards", "nudge_inactive_at", c.id);
            out.reengageInactive++;
          }
        });
      }
    }
  } catch (e: any) {
    out.errors.push(`reengage_inactive: ${e?.message ?? "error"}`);
  }

  // ── 2d. Invitation à laisser un avis Google (conforme) ──────────
  // Commerces ayant activé `review_invite` ET renseigné un lien d'avis : on
  // invite les clients FIDÈLES (au moins une carte complétée) qui n'ont jamais
  // été invités. E-mail neutre, aucune récompense liée à l'avis, envoi unique.
  const REVIEW_INVITE_MAX_PER_RUN = 200; // garde-fou anti-rafale
  try {
    const { data: vcfgs, error: vcErr } = await db
      .from("wheel_configs")
      .select("business_id, review_url, review_enabled")
      .eq("review_invite", true);
    if (vcErr) {
      // Colonne 0062 absente → fonctionnalité pas déployée : on ignore.
      if (!isMissingColumnError(vcErr)) {
        out.errors.push(`review_invite: ${vcErr.message}`);
      }
    } else if ((vcfgs ?? []).length) {
      const ids = [...new Set((vcfgs as any[]).map((c) => c.business_id))];
      const { data: bizs, error: bizsError } = await db
        .from("businesses")
        .select("id, name, status")
        .in("id", ids);
      if (bizsError) throw bizsError;
      const bizBy = new Map((bizs ?? []).map((b: any) => [b.id, b]));

      for (const cfg of vcfgs as any[]) {
        const biz: any = bizBy.get(cfg.business_id);
        if (!biz || biz.status !== "active") continue;
        // Lien d'avis obligatoire et durci (anti-XSS) ; avis non désactivé.
        if (cfg.review_enabled === false) continue;
        const reviewHref = hardenExternalUrl(cfg.review_url);
        if (!reviewHref) continue;

        const { data: cards, error: cardsError } = await db
          .from("loyalty_cards")
          .select(
            "id, email, rewards_earned, marketing_ok, unsubscribed_at, review_invite_at"
          )
          .eq("business_id", cfg.business_id)
          .eq("marketing_ok", true)
          .is("unsubscribed_at", null)
          .is("review_invite_at", null)
          .gte("rewards_earned", 1);
        if (cardsError) throw cardsError;

        const eligible = (cards ?? [])
          .filter((c: any) => isReviewInviteEligible(c))
          .slice(0, REVIEW_INVITE_MAX_PER_RUN);
        const shop = escapeHtml(biz.name || "votre commerce");
        const safeHref = escapeHtml(reviewHref);

        await mapLimit(eligible, 5, async (c: any) => {
          const unsub = `${SITE}/api/unsubscribe?b=${cfg.business_id}&e=${encodeURIComponent(
            Buffer.from(c.email).toString("base64url")
          )}&t=${unsubToken(cfg.business_id, c.email)}`;
          const ok = await queueOrSend({
            businessId: cfg.business_id,
            to: c.email,
            subject: `Un petit avis pour ${biz.name} ?`,
            fromName: `${biz.name} via Kado`,
            marketing: true,
            html: emailLayout({
              preview: "Votre avis nous aiderait beaucoup.",
              heading: "Merci pour votre fidélité ! 🙏",
              emoji: "⭐",
              bodyHtml: `Merci de faire partie des clients fidèles de <b>${shop}</b> !<br><br>Si vous avez un instant, un avis sur Google nous aiderait énormément à nous faire connaître. C'est totalement libre et sans obligation.<br><br><a href="${safeHref}" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Laisser un avis Google</a>`,
              footnote: `Message lié à votre carte de fidélité, envoyé une seule fois. <a href="${unsub}" style="color:#9a94b4;">Ne plus recevoir ces e-mails</a>`,
            }),
          });
          if (ok) {
            await markSent("loyalty_cards", "review_invite_at", c.id);
            out.reviewInvites++;
          }
        });
      }
    }
  } catch (e: any) {
    out.errors.push(`review_invite: ${e?.message ?? "error"}`);
  }

  // ── 2d-bis. Invitation avis élargie (tous les clients / leads) ──
  // Commerces ayant activé `review_invite_leads` ET renseigné un lien d'avis :
  // on invite les clients ayant simplement laissé leur e-mail (leads), en PLUS
  // des fidèles (bloc précédent). E-mail neutre, non récompensé, envoi unique
  // (`review_invite_leads_at`), respect de la désinscription. Les leads déjà
  // FIDÈLES sont exclus (couverts par l'invitation fidèles) → pas de doublon.
  const REVIEW_INVITE_LEADS_MAX_PER_RUN = 200; // garde-fou anti-rafale
  try {
    const { data: lcfgs, error: lcErr } = await db
      .from("wheel_configs")
      .select("business_id, review_url, review_enabled")
      .eq("review_invite_leads", true);
    if (lcErr) {
      // Colonne 0079 absente → fonctionnalité pas déployée : on ignore.
      if (!isMissingColumnError(lcErr)) {
        out.errors.push(`review_invite_leads: ${lcErr.message}`);
      }
    } else if ((lcfgs ?? []).length) {
      const ids = [...new Set((lcfgs as any[]).map((c) => c.business_id))];
      const { data: bizs, error: bizsError } = await db
        .from("businesses")
        .select("id, name, status")
        .in("id", ids);
      if (bizsError) throw bizsError;
      const bizBy = new Map((bizs ?? []).map((b: any) => [b.id, b]));

      for (const cfg of lcfgs as any[]) {
        const biz: any = bizBy.get(cfg.business_id);
        if (!biz || biz.status !== "active") continue;
        if (cfg.review_enabled === false) continue;
        const reviewHref = hardenExternalUrl(cfg.review_url);
        if (!reviewHref) continue;

        const { data: leads, error: leadsError } = await db
          .from("leads")
          .select("id, email, unsubscribed_at, review_invite_leads_at")
          .eq("business_id", cfg.business_id)
          .is("unsubscribed_at", null)
          .is("review_invite_leads_at", null)
          .not("email", "is", null);
        if (leadsError) throw leadsError;

        const candidates = (leads ?? []).filter((l: any) =>
          isLeadReviewInviteEligible(l)
        );
        if (!candidates.length) continue;

        // Exclut les leads DÉJÀ fidèles (invités par le bloc fidèles) : pas de
        // doublon. Comparaison insensible à la casse (cartes en minuscules).
        const emailsLower = [
          ...new Set(candidates.map((c: any) => c.email.toLowerCase())),
        ];
        const { data: cards, error: cardsError } = await db
          .from("loyalty_cards")
          .select("email")
          .eq("business_id", cfg.business_id)
          .in("email", emailsLower);
        if (cardsError) throw cardsError;
        const hasCard = new Set(
          (cards ?? []).map((c: any) => (c.email || "").toLowerCase())
        );

        const eligible = candidates
          .filter((c: any) => !hasCard.has(c.email.toLowerCase()))
          .slice(0, REVIEW_INVITE_LEADS_MAX_PER_RUN);
        const shop = escapeHtml(biz.name || "votre commerce");
        const safeHref = escapeHtml(reviewHref);

        await mapLimit(eligible, 5, async (l: any) => {
          const unsub = `${SITE}/api/unsubscribe?b=${cfg.business_id}&e=${encodeURIComponent(
            Buffer.from(l.email).toString("base64url")
          )}&t=${unsubToken(cfg.business_id, l.email)}`;
          const ok = await queueOrSend({
            businessId: cfg.business_id,
            to: l.email,
            subject: `Un petit avis pour ${biz.name} ?`,
            fromName: `${biz.name} via Kado`,
            marketing: true,
            html: emailLayout({
              preview: "Votre avis nous aiderait beaucoup.",
              heading: "Un petit avis pour nous ? 🙏",
              emoji: "⭐",
              bodyHtml: `Merci d'être passé chez <b>${shop}</b> !<br><br>Si vous avez un instant, un avis sur Google nous aiderait énormément à nous faire connaître. C'est totalement libre et sans obligation.<br><br><a href="${safeHref}" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Laisser un avis Google</a>`,
              footnote: `Message envoyé une seule fois. <a href="${unsub}" style="color:#9a94b4;">Ne plus recevoir ces e-mails</a>`,
            }),
          });
          if (ok) {
            await markSent("leads", "review_invite_leads_at", l.id);
            out.reviewInvitesLeads++;
          }
        });
      }
    }
  } catch (e: any) {
    out.errors.push(`review_invite_leads: ${e?.message ?? "error"}`);
  }

  // ── 2e. Relance de conversion « a joué, pas de carte » ──────────
  // Commerces ayant activé `convert_nudge` + fidélité : on invite les joueurs
  // ayant laissé leur e-mail (lead) mais sans carte de fidélité à en ouvrir une.
  // E-mail unique, respecte la désinscription.
  const CONVERT_NUDGE_MAX_PER_RUN = 200; // garde-fou anti-rafale
  try {
    const { data: ccfgs, error: ccErr } = await db
      .from("wheel_configs")
      .select("business_id")
      .eq("convert_nudge", true)
      .eq("loyalty_enabled", true);
    if (ccErr) {
      // Colonne 0066 absente → fonctionnalité pas déployée : on ignore.
      if (!isMissingColumnError(ccErr)) {
        out.errors.push(`convert_nudge: ${ccErr.message}`);
      }
    } else if ((ccfgs ?? []).length) {
      const ids = [...new Set((ccfgs as any[]).map((c) => c.business_id))];
      const { data: bizs, error: bizsError } = await db
        .from("businesses")
        .select("id, name, slug, status")
        .in("id", ids);
      if (bizsError) throw bizsError;
      const bizBy = new Map((bizs ?? []).map((b: any) => [b.id, b]));
      const nowMs = Date.now();
      const minAgeIso = new Date(
        nowMs - CONVERT_MIN_AGE_DAYS * 864e5
      ).toISOString(); // ≥ 3 j
      const maxAgeIso = new Date(
        nowMs - CONVERT_MAX_AGE_DAYS * 864e5
      ).toISOString(); // ≤ 45 j

      for (const cfg of ccfgs as any[]) {
        const biz: any = bizBy.get(cfg.business_id);
        if (!biz || biz.status !== "active") continue;

        const { data: leads, error: leadsError } = await db
          .from("leads")
          .select("id, email, unsubscribed_at, convert_nudge_at, created_at")
          .eq("business_id", cfg.business_id)
          .is("unsubscribed_at", null)
          .is("convert_nudge_at", null)
          .not("email", "is", null)
          .lte("created_at", minAgeIso)
          .gte("created_at", maxAgeIso)
          .limit(CONVERT_NUDGE_MAX_PER_RUN * 2);
        if (leadsError) throw leadsError;

        const candidates = (leads ?? []).filter((l: any) =>
          isConvertNudgeEligible(l, nowMs)
        );
        if (!candidates.length) continue;

        // Exclut les leads ayant DÉJÀ une carte de fidélité (comparaison
        // insensible à la casse : les cartes stockent l'e-mail en minuscules).
        const emailsLower = [
          ...new Set(candidates.map((c: any) => c.email.toLowerCase())),
        ];
        const { data: cards, error: cardsError } = await db
          .from("loyalty_cards")
          .select("email")
          .eq("business_id", cfg.business_id)
          .in("email", emailsLower);
        if (cardsError) throw cardsError;
        const hasCard = new Set(
          (cards ?? []).map((c: any) => (c.email || "").toLowerCase())
        );

        const eligible = candidates
          .filter((c: any) => !hasCard.has(c.email.toLowerCase()))
          .slice(0, CONVERT_NUDGE_MAX_PER_RUN);
        const shop = escapeHtml(biz.name || "votre commerce");
        const cardUrl = `${SITE}/${biz.slug}/fidelite`;

        await mapLimit(eligible, 5, async (l: any) => {
          const unsub = `${SITE}/api/unsubscribe?b=${cfg.business_id}&e=${encodeURIComponent(
            Buffer.from(l.email).toString("base64url")
          )}&t=${unsubToken(cfg.business_id, l.email)}`;
          const ok = await queueOrSend({
            businessId: cfg.business_id,
            to: l.email,
            subject: `Ouvrez votre carte de fidélité chez ${biz.name} 🎟️`,
            fromName: `${biz.name} via Kado`,
            marketing: true,
            html: emailLayout({
              preview: "Cumulez des récompenses à chaque visite.",
              heading: "Et si vous cumuliez des récompenses ? 🎟️",
              emoji: "🎟️",
              bodyHtml: `Vous avez récemment joué chez <b>${shop}</b> — merci&nbsp;! Saviez-vous qu'il existe une <b>carte de fidélité</b> ? Ouvrez la vôtre en quelques secondes et gagnez des récompenses à chaque visite.<br><br><a href="${cardUrl}" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Ouvrir ma carte de fidélité</a>`,
              footnote: `Message unique lié à votre passage chez ${shop}. <a href="${unsub}" style="color:#9a94b4;">Ne plus recevoir ces e-mails</a>`,
            }),
          });
          if (ok) {
            await markSent("leads", "convert_nudge_at", l.id);
            out.convertNudges++;
          }
        });
      }
    }
  } catch (e: any) {
    out.errors.push(`convert_nudge: ${e?.message ?? "error"}`);
  }

  // ── 3a. Campagnes programmées arrivées à échéance ───────────────
  // On les transforme en file d'envoi étalé (traitée juste après).
  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    // Sélection tolérante : la colonne channel peut manquer (migration 0026)
    let due: any[] | null = null;
    {
      const r1 = await db
        .from("campaigns")
        .select("id, business_id, subject, body, channel")
        .is("sent_at", null)
        .not("scheduled_for", "is", null)
        .lte("scheduled_for", todayStr);
      if (!r1.error) due = r1.data;
      else {
        const r2 = await db
          .from("campaigns")
          .select("id, business_id, subject, body")
          .is("sent_at", null)
          .not("scheduled_for", "is", null)
          .lte("scheduled_for", todayStr);
        if (r2.error) throw new Error(r2.error.message);
        due = r2.data;
      }
    }

    for (const c of due ?? []) {
      const { data: biz, error: bizError } = await db
        .from("businesses")
        .select("id, name, slug, status, subscription_status, campaigns_addon")
        .eq("id", c.business_id)
        .maybeSingle();
      // Lecture en panne ≠ option résiliée : on retentera demain.
      if (bizError) throw bizError;
      const entitled =
        biz &&
        biz.status === "active" &&
        (biz.subscription_status === "trial" || (biz as any).campaigns_addon);
      if (!entitled) {
        // commerce inactif ou option résiliée : classée sans envoi
        await db
          .from("campaigns")
          .update({ sent_at: new Date().toISOString() })
          .eq("id", c.id);
        continue;
      }
      const channel = ["email", "push", "both"].includes(c.channel)
        ? c.channel
        : "both";
      const audience =
        channel !== "push"
          ? await buildCampaignAudience(db, c.business_id)
          : [];
      // Campagne classée AVANT le push : sinon un échec le renverrait demain.
      const { error: startError } = await db
        .from("campaigns")
        .update({
          scheduled_for: null,
          ...(audience.length > 0
            ? { pending_recipients: audience }
            : { sent_at: new Date().toISOString() }),
        })
        .eq("id", c.id);
      if (startError) throw startError;
      // Push aux clients abonnés aux offres, au démarrage de la campagne
      let pushed = 0;
      if (channel !== "email") {
        try {
          pushed = await sendPushToClients(db, c.business_id, {
            title: `${biz.name} : ${c.subject}`.slice(0, 80),
            body: String(c.body ?? "").slice(0, 140),
            url: `/${biz.slug}`,
          });
        } catch {
          /* jamais bloquant */
        }
      }
      // compteur push (tolérant si la colonne manque ; sinon on ne gobe plus
      // une vraie panne — le cron poursuit quoi qu'il arrive).
      if (pushed > 0) {
        try {
          const { error } = await db
            .from("campaigns")
            .update({ pushed_count: pushed })
            .eq("id", c.id);
          if (error && !isMissingColumnError(error)) {
            reportError(error, { where: "cron/daily.pushed_count", campaign: c.id });
          }
        } catch (e) {
          reportError(e, { where: "cron/daily.pushed_count", campaign: c.id });
        }
      }
    }
  } catch (e: any) {
    out.errors.push(`scheduled: ${e?.message ?? "error"}`);
  }

  // ── 3b. Envoi étalé : une fournée par jour et par campagne ──────
  try {
    const { data: drips, error } = await db
      .from("campaigns")
      .select("id, business_id, subject, body, sent_count, pending_recipients")
      .is("sent_at", null)
      .not("pending_recipients", "is", null);
    if (error) throw new Error(error.message);

    for (const c of drips ?? []) {
      const pending: string[] = (c as any).pending_recipients ?? [];
      if (pending.length === 0) {
        await db
          .from("campaigns")
          .update({ pending_recipients: null, sent_at: new Date().toISOString() })
          .eq("id", c.id);
        continue;
      }
      const { data: biz, error: bizError } = await db
        .from("businesses")
        .select("id, name, slug, status, subscription_status, campaigns_addon")
        .eq("id", c.business_id)
        .maybeSingle();
      if (bizError) throw bizError;
      const entitled =
        biz &&
        biz.status === "active" &&
        (biz.subscription_status === "trial" || (biz as any).campaigns_addon);
      if (!entitled) {
        await db
          .from("campaigns")
          .update({ pending_recipients: null, sent_at: new Date().toISOString() })
          .eq("id", c.id);
        continue;
      }

      const chunk = pending.slice(0, DAILY_CHUNK);
      const rest = pending.slice(DAILY_CHUNK);
      // La liste date du lancement : on retire ceux qui se sont désinscrits
      // depuis (l'envoi s'étale sur plusieurs jours).
      const stillOptedIn = new Set(
        await buildCampaignAudience(db, biz.id, Infinity)
      );
      const recipients = chunk.filter((email) => stillOptedIn.has(email.toLowerCase()));
      const { email: owner } = await getOwnerContact(db, biz.id);
      const sent = await sendBatch(
        buildCampaignPayloads(
          { id: biz.id, name: biz.name, slug: biz.slug },
          owner ?? undefined,
          c.subject,
          c.body,
          recipients
        )
      );
      const { error: dripError } = await db
        .from("campaigns")
        .update({
          sent_count: (c.sent_count || 0) + sent,
          ...(rest.length > 0
            ? { pending_recipients: rest }
            : { pending_recipients: null, sent_at: new Date().toISOString() }),
        })
        .eq("id", c.id);
      if (dripError) throw dripError;
      out.campaigns++;
    }
  } catch (e: any) {
    out.errors.push(`campaigns: ${e?.message ?? "error"}`);
  }

  // ── 4. Récap hebdo (le lundi) ───────────────────────────────────
  try {
    const isMonday = new Date().getUTCDay() === 1;
    if (isMonday) {
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      const twoWeeksAgo = new Date(Date.now() - 14 * 864e5).toISOString();
      const fiveDaysAgo = new Date(Date.now() - 5 * 864e5).toISOString();
      // Envoi d'un récap à un commerce (partagé entre le chemin agrégé et le
      // repli). `name`/`recap_sent_at` viennent de la table businesses.
      const sendRecap = async (r: {
        business_id: string;
        name: string;
        recap_sent_at?: string | null;
        tours: number;
        gagnes: number;
        echanges: number;
        emails: number;
        fid: number;
        prev_tours: number;
        prev_emails: number;
        prev_fid: number;
      }) => {
        // anti-doublon si le cron se déclenche deux fois
        if (r.recap_sent_at && r.recap_sent_at > fiveDaysAgo) return;
        if (r.tours + r.emails + r.fid === 0) return; // rien à raconter

        const dTours = recapDeltaLabel(r.tours, r.prev_tours);
        const dEmails = recapDeltaLabel(r.emails, r.prev_emails);
        const dFid = recapDeltaLabel(r.fid, r.prev_fid);
        const deltaCell = (d: string | null) =>
          d
            ? `<span style="font-size:12px;color:#8a83a0;">&nbsp;${d}</span>`
            : "";

        const { email } = await getOwnerContact(db, r.business_id);
        if (!email) return;

        const res = await sendEmail({
          to: email,
          subject: `Votre semaine Kado — ${r.tours} tour${r.tours > 1 ? "s" : ""} joué${r.tours > 1 ? "s" : ""}`,
          html: emailLayout({
            preview: "Le résumé d'activité de votre commerce.",
            heading: "Votre semaine en un coup d'œil",
            emoji: "📊",
            bodyHtml: `Bonjour,<br><br>Voici l'activité de <b>${r.name}</b> ces 7 derniers jours&nbsp;<span style="color:#8a83a0;">(avec l'évolution vs la semaine précédente)</span>&nbsp;:<br><br><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:15px;line-height:2;"><tr><td>🎡 Parties jouées</td><td align="right"><b>${r.tours}</b>${deltaCell(dTours)}</td></tr><tr><td>🎁 Cadeaux gagnés</td><td align="right"><b>${r.gagnes}</b></td></tr><tr><td>🛍️ Cadeaux échangés en caisse</td><td align="right"><b>${r.echanges}</b></td></tr><tr><td>📧 E-mails clients capturés</td><td align="right"><b>${r.emails}</b>${deltaCell(dEmails)}</td></tr><tr><td>🎟️ Nouvelles cartes de fidélité</td><td align="right"><b>${r.fid}</b>${deltaCell(dFid)}</td></tr></table><br><a href="${SITE}/dashboard" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Voir mon tableau de bord</a>`,
            footnote:
              "Astuce : plus votre affiche QR est visible, plus vos clients jouent.",
          }),
        });
        if (res.ok) {
          await db
            .from("businesses")
            .update({ recap_sent_at: new Date().toISOString() })
            .eq("id", r.business_id);
          out.recaps++;
        }
      };

      // Chemin agrégé (RPC 0065) : UNE requête pour tous les commerces actifs
      // AYANT eu de l'activité cette semaine. Repli par-commerce si absente.
      const rpc = await db.rpc("recap_weekly_stats", {
        week_start: weekAgo,
        prev_start: twoWeeksAgo,
      });
      const rows = rpc.error ? null : parseRecapRows(rpc.data);

      if (rows) {
        if (rows.length) {
          const { data: bizRows } = await db
            .from("businesses")
            .select("id, name, recap_sent_at")
            .in(
              "id",
              rows.map((r) => r.business_id)
            );
          const bizBy = new Map((bizRows ?? []).map((b: any) => [b.id, b]));
          await mapLimit(rows, 5, async (r) => {
            const biz: any = bizBy.get(r.business_id);
            if (!biz) return;
            await sendRecap({
              ...r,
              name: biz.name || "votre commerce",
              recap_sent_at: biz.recap_sent_at,
            });
          });
        }
      } else {
        // Repli pré-migration : agrégation par commerce (O(7·N) requêtes).
        const { data: actives, error } = await db
          .from("businesses")
          .select("id, name, slug, recap_sent_at")
          .eq("status", "active");
        if (error) throw new Error(error.message);

        await mapLimit(actives ?? [], 5, async (biz) => {
          if (biz.recap_sent_at && biz.recap_sent_at > fiveDaysAgo) return;

          const [
            { data: plays },
            { count: leads },
            { count: fidNew },
            { count: redeemed },
            { count: prevTours },
            { count: prevLeads },
            { count: prevFid },
          ] = await Promise.all([
            db
              .from("plays")
              .select("prize_label")
              .eq("business_id", biz.id)
              .gte("created_at", weekAgo),
            db
              .from("leads")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id)
              .gte("created_at", weekAgo),
            db
              .from("loyalty_cards")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id)
              .gte("created_at", weekAgo),
            db
              .from("plays")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id)
              .not("redeemed_at", "is", null)
              .gte("redeemed_at", weekAgo),
            db
              .from("plays")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id)
              .gte("created_at", twoWeeksAgo)
              .lt("created_at", weekAgo),
            db
              .from("leads")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id)
              .gte("created_at", twoWeeksAgo)
              .lt("created_at", weekAgo),
            db
              .from("loyalty_cards")
              .select("*", { count: "exact", head: true })
              .eq("business_id", biz.id)
              .gte("created_at", twoWeeksAgo)
              .lt("created_at", weekAgo),
          ]);

          await sendRecap({
            business_id: biz.id,
            name: biz.name || "votre commerce",
            recap_sent_at: biz.recap_sent_at,
            tours: plays?.length ?? 0,
            gagnes: (plays ?? []).filter((p) => !labelIsLosing(p.prize_label))
              .length,
            echanges: redeemed ?? 0,
            emails: leads ?? 0,
            fid: fidNew ?? 0,
            prev_tours: prevTours ?? 0,
            prev_emails: prevLeads ?? 0,
            prev_fid: prevFid ?? 0,
          });
        });
      }
    }
  } catch (e: any) {
    out.errors.push(`recaps: ${e?.message ?? "error"}`);
  }

  // ── 5. Tirage au sort programmé (fréquence + date choisies) ─────
  try {
    const now = new Date();
    const nowIso = now.toISOString();
    // Inversion N+1 (Perf P4) : au lieu de scanner TOUS les commerces actifs
    // avec une requête wheel_configs chacun, on récupère directement les configs
    // « tirage activé » (ensemble bien plus petit) puis leurs commerces en un
    // seul `.in()`. Lecture tolérante : colonnes 0030/0031 absentes → bloc sauté.
    const { data: drawConfigs, error: dcErr } = await db
      .from("wheel_configs")
      .select(
        "business_id, monthly_draw, monthly_draw_prize, draw_period_days, draw_next_at"
      )
      .eq("monthly_draw", true);
    const drawList = dcErr ? [] : ((drawConfigs as any[]) ?? []);
    let drawBizById = new Map<string, any>();
    if (drawList.length) {
      const ids = Array.from(new Set(drawList.map((c) => c.business_id)));
      const { data: bizRows, error: bizRowsError } = await db
        .from("businesses")
        .select("id, name, status")
        .in("id", ids)
        .eq("status", "active");
      if (bizRowsError) throw bizRowsError;
      drawBizById = new Map((bizRows ?? []).map((b: any) => [b.id, b]));
    }

    for (const cfg2 of drawList) {
      // Commerce inactif/supprimé (ou hors du set actif) → on ignore ce tirage.
      const biz = drawBizById.get(cfg2.business_id);
      if (!biz) continue;

      const period = Math.min(365, Math.max(1, Number(cfg2.draw_period_days) || 30));

      // Pas de date programmée → on programme le prochain sans tirer maintenant.
      if (!cfg2.draw_next_at) {
        await db
          .from("wheel_configs")
          .update({ draw_next_at: new Date(Date.now() + period * 864e5).toISOString() })
          .eq("business_id", biz.id);
        continue;
      }
      // Pas encore l'heure ?
      if (cfg2.draw_next_at > nowIso) continue;

      // Participants : e-mails uniques laissés depuis la fenêtre = une période
      const windowStart = new Date(Date.now() - period * 864e5).toISOString();
      const entries = await fetchAllRows<{ email: string | null }>((from, to) =>
        db
          .from("leads")
          .select("email")
          .eq("business_id", biz.id)
          .gte("created_at", windowStart)
          .not("email", "is", null)
          .order("id")
          .range(from, to)
      );
      const emails = Array.from(
        new Set(
          entries
            .map((e) => (e.email || "").trim().toLowerCase())
            .filter(Boolean)
        )
      );

      // Reprogramme le prochain tirage (ancré sur la date, rattrape si en retard)
      let next = new Date(cfg2.draw_next_at);
      do {
        next = new Date(next.getTime() + period * 864e5);
      } while (next <= now);
      const reprog = {
        draw_next_at: next.toISOString(),
        monthly_draw_at: nowIso,
      };

      if (emails.length === 0) {
        await db.from("wheel_configs").update(reprog).eq("business_id", biz.id);
        continue;
      }

      // Reprogrammé AVANT les e-mails : si l'écriture échoue, aucun gagnant n'est
      // annoncé, au lieu d'un nouveau gagnant chaque matin.
      const { error: drawError } = await db
        .from("wheel_configs")
        .update(reprog)
        .eq("business_id", biz.id);
      if (drawError) throw drawError;

      const winner = emails[Math.floor(Math.random() * emails.length)];
      const prize =
        (cfg2.monthly_draw_prize || "").trim() || "un cadeau spécial";
      const code = generateCode();

      // E-mail au gagnant
      await sendEmail({
        to: winner,
        subject: `🎉 Vous avez gagné le tirage au sort chez ${biz.name} !`,
        html: emailLayout({
          preview: "Bonne nouvelle : vous êtes le gagnant du tirage !",
          heading: "🎉 Vous avez gagné !",
          emoji: "🎲",
          bodyHtml: `Bonjour,<br><br>Bravo&nbsp;! Vous avez été tiré(e) au sort parmi les participants chez <b>${biz.name}</b>.<br><br>Votre lot&nbsp;: <b>${prize}</b><br><br>Présentez ce code en boutique pour le récupérer&nbsp;:<br><br><div style="font-size:26px;font-weight:800;letter-spacing:3px;background:#f6f1ff;color:#1b1035;padding:14px;border-radius:12px;text-align:center;">${code}</div><br>À très vite&nbsp;!`,
          footnote: "Jeu gratuit sans obligation d'achat.",
        }),
      });

      // E-mail au commerçant (avec l'identité du gagnant)
      const { email: owner } = await getOwnerContact(db, biz.id);
      if (owner) {
        await sendEmail({
          to: owner,
          subject: `Tirage au sort — votre gagnant (${biz.name})`,
          html: emailLayout({
            preview: "Le gagnant du tirage a été désigné.",
            heading: "Votre tirage au sort",
            emoji: "🎲",
            bodyHtml: `Le tirage au sort de <b>${biz.name}</b> a désigné un gagnant&nbsp;:<br><br>👤 <b>${winner}</b><br>🎁 Lot&nbsp;: <b>${prize}</b><br>🔑 Code&nbsp;: <b>${code}</b><br><br>Le gagnant a reçu ce code par e-mail. Remettez-lui son lot lorsqu'il le présente en caisse.<br><br>Prochain tirage&nbsp;: <b>${next.toLocaleDateString("fr-FR")}</b>.`,
            footnote: `${emails.length} participant${emails.length > 1 ? "s" : ""} sur cette période.`,
          }),
        });
      }

      out.draws++;
    }
  } catch (e: any) {
    out.errors.push(`draws: ${e?.message ?? "error"}`);
  }

  // ── 6. Purge RGPD du journal de consentement (rétention ~3 ans) ─────────
  // Supprime les événements anciens DÉJÀ remplacés par un plus récent ; le
  // dernier état de chaque sujet est toujours conservé (cf. migration 0052).
  // Tolérant : si la fonction n'est pas encore déployée, on ignore sans casser.
  try {
    const { data, error } = await db.rpc("purge_old_consent_events");
    if (error) {
      // Fonction absente (migration 0052 non appliquée) → on ignore en silence.
      if (!/function .*purge_old_consent_events.* does not exist/i.test(error.message)) {
        out.errors.push(`consent_purge: ${error.message}`);
      }
    } else if (typeof data === "number") {
      out.consentPurged = data;
    }
  } catch (e: any) {
    out.errors.push(`consent_purge: ${e?.message ?? "error"}`);
  }

  // ── 7. Rafraîchit le cache des stats admin (évite le scan complet de
  // `plays` à chaque ouverture de /admin). Best-effort : absent = ignoré.
  try {
    const { error } = await db.rpc("refresh_admin_stats");
    if (error && !/function .*refresh_admin_stats.* does not exist/i.test(error.message)) {
      out.errors.push(`admin_stats: ${error.message}`);
    }
  } catch (e: any) {
    out.errors.push(`admin_stats: ${e?.message ?? "error"}`);
  }

  // ── 8. Drain de la file d'e-mails : on envoie ce qui a été enfilé, dans un
  // budget de temps (≤ ~45 s depuis le début) pour tenir dans la fenêtre de
  // 60 s. Le reste part au prochain passage / via le cron dédié. No-op si la
  // file n'existe pas (0069 non appliquée).
  try {
    const drain = await drainEmailQueue(db, {
      max: 800,
      deadlineMs: cronStartedAt + 45_000,
    });
    out.emailsSent = drain.sent;
  } catch (e: any) {
    out.errors.push(`email_drain: ${e?.message ?? "error"}`);
  }

  // Heartbeat : prouve au contrôle de santé que le cron a bien tourné
  await setSystemState("cron_daily_last_run", new Date().toISOString());

  // Remonte les erreurs éventuelles à Sentry (sans bloquer le cron)
  if (out.errors.length) {
    reportError(new Error(`cron/daily: ${out.errors.length} erreur(s)`), {
      where: "cron/daily",
      errors: out.errors,
    });
  }

  return Response.json({ ok: out.errors.length === 0, ...out }, {
    status: out.errors.length === 0 ? 200 : 500,
  });
}
