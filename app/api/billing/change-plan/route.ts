import { NextRequest } from "next/server";
import { getMyBusiness } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/report";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PRICE_MAP: Record<string, string | undefined> = {
  essentiel: process.env.STRIPE_PRICE_ESSENTIEL,
  roue: process.env.STRIPE_PRICE_ROUE,
  fidelite: process.env.STRIPE_PRICE_FIDELITE,
  complet: process.env.STRIPE_PRICE_COMPLET,
  comptoir: process.env.STRIPE_PRICE_COMPTOIR,
};

export async function POST(req: NextRequest) {
  const { business } = await getMyBusiness();
  if (!business) {
    return Response.json({ error: "not_authenticated" }, { status: 401 });
  }

  let body: { plan?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const plan = body.plan;
  if (!plan || !["essentiel", "roue", "fidelite", "complet", "comptoir"].includes(plan)) {
    return Response.json({ error: "invalid_plan" }, { status: 400 });
  }

  if (plan === business.plan) {
    return Response.json({ ok: true, unchanged: true });
  }

  const db = getAdminClient();

  // Sans abonnement Stripe, la formule se choisit au paiement : l'écrire ici
  // donnerait accès à une formule supérieure sans rien facturer.
  if (!business.stripe_subscription_id) {
    return Response.json({ error: "subscribe_first" }, { status: 409 });
  }

  const newPriceId = PRICE_MAP[plan];
  if (!newPriceId && plan === "essentiel") {
    return Response.json({ error: "essentiel_price_not_configured" }, { status: 500 });
  }
  if (!newPriceId) {
    return Response.json({ error: "no_price_configured" }, { status: 500 });
  }

  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(
    business.stripe_subscription_id
  );
  // L'article à remplacer est celui de la FORMULE (pas l'option Campagnes,
  // qui est un article séparé du même abonnement).
  const planPrices = Object.values(PRICE_MAP).filter(Boolean);
  const planItem = sub.items.data.find((it) => {
    const pid = typeof it.price === "string" ? it.price : it.price?.id;
    return pid && planPrices.includes(pid);
  });
  const itemId = planItem?.id ?? (plan === "essentiel" ? undefined : sub.items.data[0]?.id);
  if (!itemId) {
    return Response.json({ error: "no_sub_item" }, { status: 500 });
  }

  await stripe.subscriptions.update(business.stripe_subscription_id, {
    items: [{ id: itemId, price: newPriceId }],
    metadata: { ...sub.metadata, plan },
    proration_behavior: "create_prorations",
  });

  // Stripe a déjà changé la formule : si l'écriture échoue, le webhook
  // d'abonnement la rattrape. On signale sans annoncer un échec.
  const { error } = await db.from("businesses").update({ plan }).eq("id", business.id);
  if (error) reportError(error, { where: "billing/change-plan" });

  return Response.json({ ok: true });
}
