/**
 * Prospection Kado — exécution d'un lot d'envoi email (partagé cron + admin).
 *
 * Envoie les emails APPROUVÉS dans la limite du plafond, en respectant la liste
 * de désinscription et le statut du prospect. Idempotent (message → 'sent').
 */
import { getAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/db-pages";
import { sendProspectEmail, finalizeBody } from "@/lib/prospection/sender";
import { unsubUrl } from "@/lib/prospection/unsub";
import {
  renderFollowupEmail,
  renderLastEmail,
  type GeneratedEmail,
  type TemplateContext,
} from "@/lib/prospection/templates";
import { aiWriterConfigured, writeFollowupWithAI } from "@/lib/prospection/ai-writer";
import { verifyEmail, type EmailVerdict } from "@/lib/prospection/verify-email";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://kado-app.fr";

/**
 * Contenu d'une relance : par IA si `ANTHROPIC_API_KEY` est présent, sinon
 * gabarit. Repli automatique sur le gabarit à la moindre erreur IA (on ne
 * bloque jamais un envoi de relance).
 */
async function followupEmail(
  ctx: TemplateContext,
  kind: "followup" | "last"
): Promise<GeneratedEmail> {
  if (aiWriterConfigured()) {
    try {
      return await writeFollowupWithAI(ctx, kind);
    } catch {
      // repli silencieux sur le gabarit
    }
  }
  return kind === "last" ? renderLastEmail(ctx) : renderFollowupEmail(ctx);
}

export interface SendSummary {
  sent: number;
  skipped: number;
  failed: number;
  followups: number;
  /** Adresses écartées car invalides (format ou domaine sans MX) avant envoi. */
  invalid: number;
  simulated: boolean;
  cap: number; // budget d'envoi de ce passage
  dailyCap: number; // plafond quotidien effectif (après montée en charge)
}

/**
 * Montée en charge progressive ("warm-up") : sur un domaine neuf, envoyer peu au
 * début puis augmenter protège la réputation et évite le spam. Renvoie le plafond
 * du jour selon l'ancienneté (jours depuis le 1ᵉ envoi), borné par `configuredCap`.
 * Palier : J0–2 → 5, J3–6 → 10, J7–13 → 20, ensuite → plafond configuré.
 */
export function warmupCap(daysSinceStart: number, configuredCap: number): number {
  let ramp: number;
  if (daysSinceStart < 3) ramp = 5;
  else if (daysSinceStart < 7) ramp = 10;
  else if (daysSinceStart < 14) ramp = 20;
  else ramp = configuredCap;
  return Math.min(configuredCap, ramp);
}

export async function runProspectionSend(): Promise<SendSummary> {
  const configuredCap = Number(process.env.MAX_PROSPECT_EMAILS_PER_DAY || 20);
  const warmupOn = /^(1|true|on|yes)$/i.test(process.env.PROSPECT_WARMUP || "");
  // Débit par passage : par défaut = plafond quotidien (comportement actuel,
  // 1 envoi/jour). Pour un envoi espacé (ex. cron toutes les 30 min → 1 mail
  // par passage), mettre PROSPECT_SEND_BATCH=1 et un cron plus fréquent (Pro).
  const db = getAdminClient();

  // Montée en charge (warm-up) : si activée, on démarre le plafond bas et on
  // l'augmente selon l'ancienneté (jours depuis le 1ᵉ envoi enregistré).
  let dailyCap = configuredCap;
  if (warmupOn) {
    const { data: firstEvent } = await db
      .from("prospect_events")
      .select("created_at")
      .in("type", ["email_sent", "email_followup_sent"])
      .order("created_at", { ascending: true })
      .limit(1);
    const firstAt = firstEvent?.[0]?.created_at as string | undefined;
    const daysSinceStart = firstAt
      ? Math.floor((Date.now() - new Date(firstAt).getTime()) / 86_400_000)
      : 0;
    dailyCap = warmupCap(daysSinceStart, configuredCap);
  }

  const batch = Number(process.env.PROSPECT_SEND_BATCH || dailyCap);

  // Compteur quotidien réel : ce qui a déjà été envoyé aujourd'hui (initiaux +
  // relances) — garantit qu'on ne dépasse jamais le plafond, même sur plusieurs
  // passages dans la journée.
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count: sentToday, error: sentTodayError } = await db
    .from("prospect_events")
    .select("*", { count: "exact", head: true })
    .in("type", ["email_sent", "email_followup_sent"])
    .gte("created_at", startOfDay.toISOString());

  // Compteur illisible : on n'envoie rien plutôt que de dépasser le plafond.
  if (sentTodayError) throw new Error(sentTodayError.message);

  const remainingToday = Math.max(0, dailyCap - (sentToday ?? 0));
  const cap = Math.min(batch, remainingToday); // budget d'envoi de CE passage

  const out: SendSummary = { sent: 0, skipped: 0, failed: 0, followups: 0, invalid: 0, simulated: false, cap, dailyCap };
  if (cap <= 0) return out; // plafond du jour déjà atteint

  const { data, error } = await db
    .from("prospect_messages")
    .select("id, subject, body, prospect_id, prospects!inner(email, status)")
    .eq("channel", "email")
    .eq("status", "approved")
    .limit(cap * 3);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as {
    id: string;
    subject: string | null;
    body: string;
    prospect_id: string;
    prospects: { email: string | null; status: string };
  }[];

  // Liste lue en entier, et erreur levée : jamais d'envoi à un désinscrit.
  const supp = await fetchAllRows<{ email: string | null }>((from, to) =>
    db.from("suppression_list").select("email").order("id").range(from, to)
  );
  const suppressed = new Set(supp.map((s) => (s.email ?? "").toLowerCase()));

  // Cache des verdicts de vérification (évite les lookups DNS répétés).
  const verdictCache = new Map<string, EmailVerdict>();
  const checkEmail = async (addr: string): Promise<EmailVerdict> => {
    const cached = verdictCache.get(addr);
    if (cached) return cached;
    const v = await verifyEmail(addr);
    verdictCache.set(addr, v);
    return v;
  };

  for (const m of rows) {
    if (out.sent >= cap) break;
    const email = m.prospects?.email?.toLowerCase();
    if (!email || m.prospects.status === "excluded" || suppressed.has(email)) {
      out.skipped++;
      continue;
    }

    // Vérif AVANT envoi : évite les bounces (protège la réputation).
    const verdict = await checkEmail(email);
    if (verdict === "bad_format" || verdict === "no_mx") {
      const reason = verdict === "no_mx" ? "domaine sans email (MX absent)" : "email invalide (format)";
      await db.from("suppression_list").upsert({ email, reason: verdict }, { onConflict: "email" });
      await db
        .from("prospects")
        .update({ status: "excluded", exclude_reason: reason, updated_at: new Date().toISOString() })
        .eq("id", m.prospect_id);
      await db
        .from("prospect_events")
        .insert({ prospect_id: m.prospect_id, type: "email_invalid", meta: { verdict } });
      out.invalid++;
      continue;
    }

    const body = finalizeBody(m.body, email, SITE);
    const res = await sendProspectEmail({
      to: email,
      subject: m.subject ?? "Bonjour",
      text: body,
      unsubscribeUrl: unsubUrl(email, SITE),
    });
    if (!res.ok) {
      out.failed++;
      continue;
    }
    if (res.simulated) out.simulated = true;

    const { error: markError } = await db
      .from("prospect_messages")
      .update({ status: "sent", sent_at: new Date().toISOString() })
      .eq("id", m.id);
    // Envoi non mémorisé : on s'arrête pour ne pas l'envoyer à répétition.
    if (markError) throw new Error(markError.message);
    await db
      .from("prospects")
      .update({ status: "emailed", updated_at: new Date().toISOString() })
      .eq("id", m.prospect_id);
    await db
      .from("prospect_events")
      .insert({ prospect_id: m.prospect_id, type: "email_sent", meta: { simulated: res.simulated ?? false } });
    out.sent++;
  }

  // --- Relances (2ᵉ email) : contactés depuis N jours, sans réponse ---
  const delayDays = Number(process.env.PROSPECT_FOLLOWUP_DELAY_DAYS || 4);
  const cutoff = new Date(Date.now() - delayDays * 86_400_000).toISOString();

  const { data: firstsData } = await db
    .from("prospect_messages")
    .select(
      "prospect_id, sent_at, prospects!inner(name, city, category, google_reviews_count, email, status)"
    )
    .eq("channel", "email")
    .eq("step", 1)
    .eq("status", "sent")
    .lt("sent_at", cutoff)
    .limit(cap * 3);

  const firsts = (firstsData ?? []) as unknown as {
    prospect_id: string;
    prospects: {
      name: string;
      city: string | null;
      category: string | null;
      google_reviews_count: number | null;
      email: string | null;
      status: string;
    };
  }[];

  // Prospects ayant déjà reçu une relance (step 2) → à ne pas re-relancer.
  const firstIds = firsts.map((f) => f.prospect_id);
  const alreadyRelanced = new Set<string>();
  if (firstIds.length > 0) {
    const { data: seconds, error: secondsError } = await db
      .from("prospect_messages")
      .select("prospect_id")
      .eq("channel", "email")
      .eq("step", 2)
      .in("prospect_id", firstIds);
    if (secondsError) throw new Error(secondsError.message);
    for (const s of seconds ?? []) alreadyRelanced.add(s.prospect_id as string);
  }

  for (const f of firsts) {
    if (out.sent >= cap) break;
    const p = f.prospects;
    const email = p.email?.toLowerCase();
    // Uniquement ceux TOUJOURS au statut "emailed" (pas de réponse), non exclus/désinscrits.
    if (!email || p.status !== "emailed" || suppressed.has(email) || alreadyRelanced.has(f.prospect_id)) {
      continue;
    }

    const fu = await followupEmail(
      {
        name: p.name,
        city: p.city,
        category: p.category,
        google_reviews_count: p.google_reviews_count,
        seed: f.prospect_id,
      },
      "followup"
    );
    const body = finalizeBody(fu.body, email, SITE);
    const res = await sendProspectEmail({
      to: email,
      subject: fu.subject,
      text: body,
      unsubscribeUrl: unsubUrl(email, SITE),
    });
    if (!res.ok) {
      out.failed++;
      continue;
    }
    if (res.simulated) out.simulated = true;

    const { error: markError } = await db.from("prospect_messages").insert({
      prospect_id: f.prospect_id,
      channel: "email",
      step: 2,
      subject: fu.subject,
      body: fu.body,
      status: "sent",
      sent_at: new Date().toISOString(),
    });
    if (markError) throw new Error(markError.message);
    await db
      .from("prospect_events")
      .insert({ prospect_id: f.prospect_id, type: "email_followup_sent", meta: { simulated: res.simulated ?? false } });
    alreadyRelanced.add(f.prospect_id);
    out.sent++;
    out.followups++;
  }

  // --- Dernière relance (3ᵉ email, « break-up ») : relancés depuis N jours,
  // toujours sans réponse ---
  const delay2 = Number(process.env.PROSPECT_FOLLOWUP2_DELAY_DAYS || 6);
  const cutoff2 = new Date(Date.now() - delay2 * 86_400_000).toISOString();

  const { data: secondsData } = await db
    .from("prospect_messages")
    .select(
      "prospect_id, sent_at, prospects!inner(name, city, category, google_reviews_count, email, status)"
    )
    .eq("channel", "email")
    .eq("step", 2)
    .eq("status", "sent")
    .lt("sent_at", cutoff2)
    .limit(cap * 3);

  const seconds = (secondsData ?? []) as unknown as {
    prospect_id: string;
    prospects: {
      name: string;
      city: string | null;
      category: string | null;
      google_reviews_count: number | null;
      email: string | null;
      status: string;
    };
  }[];

  // Prospects ayant déjà reçu le dernier email (step 3) → à ne pas re-contacter.
  const secondIds = seconds.map((f) => f.prospect_id);
  const alreadyLast = new Set<string>();
  if (secondIds.length > 0) {
    const { data: thirds, error: thirdsError } = await db
      .from("prospect_messages")
      .select("prospect_id")
      .eq("channel", "email")
      .eq("step", 3)
      .in("prospect_id", secondIds);
    if (thirdsError) throw new Error(thirdsError.message);
    for (const t of thirds ?? []) alreadyLast.add(t.prospect_id as string);
  }

  for (const f of seconds) {
    if (out.sent >= cap) break;
    const p = f.prospects;
    const email = p.email?.toLowerCase();
    if (!email || p.status !== "emailed" || suppressed.has(email) || alreadyLast.has(f.prospect_id)) {
      continue;
    }

    const last = await followupEmail(
      {
        name: p.name,
        city: p.city,
        category: p.category,
        google_reviews_count: p.google_reviews_count,
        seed: f.prospect_id,
      },
      "last"
    );
    const body = finalizeBody(last.body, email, SITE);
    const res = await sendProspectEmail({
      to: email,
      subject: last.subject,
      text: body,
      unsubscribeUrl: unsubUrl(email, SITE),
    });
    if (!res.ok) {
      out.failed++;
      continue;
    }
    if (res.simulated) out.simulated = true;

    const { error: markError } = await db.from("prospect_messages").insert({
      prospect_id: f.prospect_id,
      channel: "email",
      step: 3,
      subject: last.subject,
      body: last.body,
      status: "sent",
      sent_at: new Date().toISOString(),
    });
    if (markError) throw new Error(markError.message);
    await db
      .from("prospect_events")
      .insert({ prospect_id: f.prospect_id, type: "email_followup_sent", meta: { simulated: res.simulated ?? false, step: 3 } });
    alreadyLast.add(f.prospect_id);
    out.sent++;
    out.followups++;
  }

  return out;
}
