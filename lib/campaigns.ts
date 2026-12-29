import type { SupabaseClient } from "@supabase/supabase-js";
import { emailLayout } from "@/lib/email";
import { unsubToken } from "@/lib/unsub";
import { isMissingColumnError } from "@/lib/db-errors";
import { fetchAllRows } from "@/lib/db-pages";

export const SITE = "https://kado-app.fr";
/** Garde-fou technique : toute la base part (étalée), dans cette limite. */
export const MAX_RECIPIENTS = 5000;
/** Essai gratuit : 10 destinataires max par campagne (1 campagne/jour). */
export const TRIAL_MAX_RECIPIENTS = 10;
/** Option payée : envoi étalé, ce nombre d'e-mails par jour maximum. */
export const DAILY_CHUNK = 100;

export function escapeHtml(s: string) {
  // Échappe aussi les guillemets : le résultat est ainsi sûr dans un CONTEXTE
  // D'ATTRIBUT (`href="..."`, `alt="..."`) autant qu'en contenu texte. Sans
  // cela, une valeur non fiable contenant `"` pouvait sortir de l'attribut.
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Audience opt-in dédupliquée d'un commerce (leads + fidélité).
 * Lève une erreur si une liste est illisible : une audience vide « par panne »
 * ferait classer la campagne comme envoyée sans aucun envoi.
 */
export async function buildCampaignAudience(
  db: SupabaseClient,
  businessId: string,
  max = MAX_RECIPIENTS
): Promise<string[]> {
  const emails = new Set<string>();
  type Row = { email: string | null; unsubscribed_at: string | null };
  const leads = await fetchAllRows<Row>((from, to) =>
    db
      .from("leads")
      .select("email, unsubscribed_at")
      .eq("business_id", businessId)
      .not("email", "is", null)
      .order("id")
      .range(from, to)
  );
  for (const l of leads) {
    if (l.email && !l.unsubscribed_at) emails.add(l.email.toLowerCase());
  }
  try {
    const cards = await fetchAllRows<Row>((from, to) =>
      db
        .from("loyalty_cards")
        .select("email, unsubscribed_at")
        .eq("business_id", businessId)
        .eq("marketing_ok", true)
        .order("id")
        .range(from, to)
    );
    for (const c of cards) {
      if (c.email && !c.unsubscribed_at) emails.add(c.email.toLowerCase());
    }
  } catch (e) {
    if (!isMissingColumnError(e)) throw e;
  }
  return [...emails].slice(0, max);
}

/** Construit les e-mails d'une campagne (désinscription signée incluse). */
export function buildCampaignPayloads(
  business: { id: string; name: string; slug: string },
  replyTo: string | undefined,
  subject: string,
  message: string,
  recipients: string[]
) {
  const bodyHtml = escapeHtml(message).replace(/\n/g, "<br>");
  // Le sujet (saisi par le commerçant) est réinjecté dans le HTML de l'e-mail
  // (titre + aperçu). On l'échappe pour empêcher toute injection HTML ; le
  // champ `subject` de l'en-tête reste brut (Resend l'encode, ce n'est pas du HTML).
  const safeSubject = escapeHtml(subject);
  return recipients.map((to) => {
    const t = unsubToken(business.id, to);
    const unsub = `${SITE}/api/unsubscribe?b=${business.id}&e=${encodeURIComponent(
      Buffer.from(to).toString("base64url")
    )}&t=${t}`;
    return {
      to,
      subject,
      fromName: `${business.name} via Kado`,
      replyTo,
      marketing: true,
      html: emailLayout({
        preview: safeSubject,
        heading: safeSubject,
        emoji: "💌",
        bodyHtml: `${bodyHtml}<br><br><a href="${SITE}/${business.slug}" style="display:inline-block;background:linear-gradient(135deg,#ff6b4a,#ff4e87);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px;">Voir ${escapeHtml(business.name)}</a>`,
        footnote: `Vous recevez cet e-mail car vous avez accepté les offres de ${escapeHtml(
          business.name
        )}. <a href="${unsub}" style="color:#9a94b4;">Se désinscrire</a>`,
      }),
    };
  });
}
