import { NextRequest } from "next/server";
import { getMyBusiness, getSessionUser } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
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

// Option « Installation clé en main » (paiement unique sur la 1re facture)
const SETUP_MAP: Record<string, string | undefined> = {
  remote: process.env.STRIPE_PRICE_SETUP_REMOTE,
  onsite: process.env.STRIPE_PRICE_SETUP_ONSITE,
};

function resolvePriceId(plan: string): string | null {
  if (plan === "essentiel") return PRICE_MAP.essentiel || null;
  return PRICE_MAP[plan] || process.env.STRIPE_PRICE_ID || null;
}

export async function POST(req: NextRequest) {
  const { business } = await getMyBusiness();
  if (!business) {
    return Response.json({ error: "not_authenticated" }, { status: 401 });
  }
  const biz = business;

  let body: { plan?: string; setup?: string; address?: string } = {};
  try {
    body = await req.json();
  } catch {
    // pas de corps = formule actuelle
  }
  const address = (body.address || "").trim().slice(0, 200) || null;

  const plan = ["essentiel", "roue", "fidelite", "complet", "comptoir"].includes(body.plan ?? "")
    ? body.plan!
    : biz.plan || "roue";

  const priceId = resolvePriceId(plan);
  if (!priceId) {
    return Response.json({ error: plan === "essentiel" ? "essentiel_price_not_configured" : "no_price_configured" }, { status: 500 });
  }

  // Option installation : refuse plutôt que d'ignorer silencieusement
  // (sinon le client croirait l'avoir achetée sans être facturé).
  const setup =
    body.setup === "remote" || body.setup === "onsite" ? body.setup : null;
  const setupPriceId = setup ? SETUP_MAP[setup] : null;
  if (setup && !setupPriceId) {
    return Response.json(
      { error: "setup_not_configured" },
      { status: 500 }
    );
  }

  const user = await getSessionUser();
  const stripe = getStripe();
  const db = getAdminClient();
  const origin = new URL(req.url).origin;

  try {
    // Un abonnement encore en cours chez Stripe : un second paiement ferait
    // payer deux fois. On vérifie l'état réel (un abonnement résilié passe).
    if (biz.stripe_subscription_id) {
      const current = await stripe.subscriptions
        .retrieve(biz.stripe_subscription_id)
        .catch((e: { code?: string }) => {
          if (e?.code === "resource_missing") return null;
          throw e;
        });
      if (current && !["canceled", "incomplete_expired"].includes(current.status)) {
        return Response.json({ error: "already_subscribed" }, { status: 409 });
      }
    }

    // Client Stripe : on réutilise l'existant seulement s'il est valide
    // dans le mode courant (sinon on le recrée — utile après un test→live).
    let customerId = (biz as any).stripe_customer_id as string | null;
    if (customerId) {
      try {
        const c = await stripe.customers.retrieve(customerId);
        if ((c as any).deleted) customerId = null;
      } catch {
        customerId = null; // n'existe pas dans ce mode
      }
    }
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user?.email ?? undefined,
        name: biz.name,
        metadata: { business_id: biz.id },
      });
      customerId = customer.id;
      await db
        .from("businesses")
        .update({ stripe_customer_id: customerId })
        .eq("id", biz.id);
    }

    // La formule n'est écrite qu'au paiement (webhook) : sinon il suffirait
    // d'ouvrir puis d'abandonner la page de paiement pour en changer.
    // Adresse fournie pour l'installation sur place (tolérant)
    if (address) {
      await db.from("businesses").update({ address }).eq("id", biz.id);
    }

    const lineItems: { price: string; quantity: number }[] = [
      { price: priceId, quantity: 1 },
    ];
    if (setupPriceId) lineItems.push({ price: setupPriceId, quantity: 1 });

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: lineItems,
      success_url: `${origin}/dashboard/billing?success=1`,
      cancel_url: `${origin}/dashboard/billing`,
      metadata: { business_id: biz.id, plan, ...(setup ? { setup } : {}) },
      subscription_data: { metadata: { business_id: biz.id, plan } },
      allow_promotion_codes: true,
      // Facturation B2B : on collecte l'adresse de facturation (obligatoire sur
      // une facture française) et un éventuel n° de TVA/SIRET, puis on les
      // enregistre sur le client Stripe (customer_update) → ils apparaissent sur
      // toutes les factures d'abonnement suivantes.
      billing_address_collection: "required",
      tax_id_collection: { enabled: true },
      customer_update: { address: "auto", name: "auto" },
    });

    return Response.json({ url: session.url });
  } catch (e: any) {
    return Response.json(
      { error: "stripe_error", detail: e?.message ?? "stripe" },
      { status: 500 }
    );
  }
}
