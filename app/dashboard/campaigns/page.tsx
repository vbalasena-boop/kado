import { getMyBusiness } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { buildCampaignAudience } from "@/lib/campaigns";
import CampaignsClient from "./CampaignsClient";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const { business } = await getMyBusiness();
  if (!business) return null;

  const db = getAdminClient();
  const isTrial = business.subscription_status === "trial";

  // Option campagnes active ? (colonne récente → tolérant)
  let addonOn = false;
  try {
    const { data } = await db
      .from("businesses")
      .select("campaigns_addon")
      .eq("id", business.id)
      .maybeSingle();
    addonOn = !!(data as any)?.campaigns_addon;
  } catch {
    /* migration non passée */
  }
  const hasAccess = isTrial || addonOn;

  // Même calcul que l'envoi réel : le nombre affiché est celui qui partira.
  const audience = await buildCampaignAudience(db, business.id);

  // Appareils abonnés aux notifications push (lecture tolérante)
  let pushAudience = 0;
  try {
    const { count } = await db
      .from("client_push_subscriptions")
      .select("*", { count: "exact", head: true })
      .eq("business_id", business.id);
    pushAudience = count ?? 0;
  } catch {
    /* table absente */
  }

  // Historique + quota (sélection tolérante : channel/pushed_count récents)
  let history: {
    id: string;
    subject: string;
    sent_count: number;
    created_at: string;
    scheduled_for: string | null;
    sent_at: string | null;
    remaining: number;
    channel: string;
    pushed: number;
  }[] = [];
  let lastCreatedAt: string | null = null;
  try {
    let rows: any[] | null = null;
    const r1 = await db
      .from("campaigns")
      .select(
        "id, subject, sent_count, created_at, scheduled_for, sent_at, pending_recipients, channel, pushed_count"
      )
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!r1.error) rows = r1.data;
    else {
      const r2 = await db
        .from("campaigns")
        .select(
          "id, subject, sent_count, created_at, scheduled_for, sent_at, pending_recipients"
        )
        .eq("business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(20);
      rows = r2.data;
    }
    history = ((rows as any) ?? []).map((r: any) => ({
      id: r.id,
      subject: r.subject,
      sent_count: r.sent_count,
      created_at: r.created_at,
      scheduled_for: r.scheduled_for ?? null,
      sent_at: r.sent_at ?? null,
      remaining: Array.isArray(r.pending_recipients)
        ? r.pending_recipients.length
        : 0,
      channel: r.channel ?? "email",
      pushed: r.pushed_count ?? 0,
    }));
    // le quota 24 h ne concerne que les campagnes incluant l'e-mail
    lastCreatedAt =
      history.find((h) => h.channel !== "push")?.created_at ?? null;
  } catch {
    /* table / colonnes absentes */
  }

  return (
    <CampaignsClient
      hasAccess={hasAccess}
      isTrial={isTrial}
      addonOn={addonOn}
      hasSubscription={!!business.stripe_subscription_id}
      audience={audience.length}
      pushAudience={pushAudience}
      businessName={business.name}
      history={history}
      lastAt={lastCreatedAt}
    />
  );
}
