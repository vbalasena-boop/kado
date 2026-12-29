import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fausseBase } from "./fausse-base";

// Les tarifs sont lus au chargement des routes : à poser avant les imports.
vi.hoisted(() => {
  process.env.STRIPE_PRICE_COMPLET = "price_complet";
});
const m = vi.hoisted(() => ({
  base: null as any,
  business: null as any,
  sub: null as any,
  subUpdate: vi.fn(),
  checkout: vi.fn(),
  event: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  getMyBusiness: async () => ({ business: m.business }),
  getSessionUser: async () => ({ email: "a@example.test" }),
}));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => m.base.client }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    customers: { retrieve: async () => ({ id: "cus" }) },
    checkout: { sessions: { create: m.checkout } },
    coupons: { create: async () => ({ id: "coupon_mois" }) },
    subscriptions: { retrieve: async () => m.sub, update: m.subUpdate },
    webhooks: { constructEvent: m.event },
  }),
}));
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async () => ({ ok: true })),
  emailLayout: () => "",
  getOwnerContact: async () => ({ email: null, businessName: null }),
}));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));

import { POST as changePlan } from "@/app/api/billing/change-plan/route";
import { POST as checkout } from "@/app/api/billing/checkout/route";
import { POST as webhook } from "@/app/api/billing/webhook/route";

const req = (body: unknown = {}) =>
  new NextRequest("https://example.test/api/billing", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "stripe-signature": "test" },
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "test");
  m.business = {
    id: "biz", name: "Test", plan: "roue", subscription_status: "active",
    stripe_customer_id: "cus", stripe_subscription_id: null,
  };
  m.base = fausseBase({ businesses: [m.business] });
  m.sub = { id: "sub", customer: "cus", status: "active", metadata: {}, items: { data: [] } };
  m.checkout.mockResolvedValue({ url: "https://checkout.test" });
});

describe("formule supérieure jamais accordée sans paiement", () => {
  it("change-plan sans abonnement Stripe → 409, formule inchangée", async () => {
    const res = await changePlan(req({ plan: "complet" }));
    expect(res.status).toBe(409);
    expect(m.business.plan).toBe("roue");
  });

  it("ouvrir la page de paiement ne change pas la formule", async () => {
    expect((await checkout(req({ plan: "complet" }))).status).toBe(200);
    expect(m.checkout).toHaveBeenCalled();
    expect(m.business.plan).toBe("roue");
  });
});

describe("abonnement déjà en cours", () => {
  it.each(["active", "trialing", "past_due", "unpaid"])("%s → pas de second paiement", async (status) => {
    m.business.stripe_subscription_id = "sub";
    m.sub.status = status;
    expect((await checkout(req({ plan: "complet" }))).status).toBe(409);
    expect(m.checkout).not.toHaveBeenCalled();
  });

  it("abonnement résilié → réabonnement possible", async () => {
    m.business.stripe_subscription_id = "sub";
    m.sub.status = "canceled";
    expect((await checkout(req({ plan: "complet" }))).status).toBe(200);
  });
});

describe("fin d'abonnement (webhook)", () => {
  const fin = (id: string) =>
    m.event.mockReturnValue({
      type: "customer.subscription.deleted",
      data: { object: { ...m.sub, id, status: "canceled", metadata: { business_id: "biz" } } },
    });

  it("suspend et détache l'abonnement, un rejeu reste sans effet", async () => {
    m.business.stripe_subscription_id = "sub";
    fin("sub");
    expect((await webhook(req())).status).toBe(200);
    expect(m.business).toMatchObject({ stripe_subscription_id: null, status: "suspended" });
    expect((await webhook(req())).status).toBe(200);
  });

  it("la fin d'un ancien abonnement ne coupe pas le nouveau", async () => {
    Object.assign(m.business, { stripe_subscription_id: "sub_neuf", status: "active" });
    fin("sub_ancien");
    expect((await webhook(req())).status).toBe(200);
    expect(m.business).toMatchObject({ stripe_subscription_id: "sub_neuf", status: "active" });
  });
});

it("parrainage : remise envoyée via `discounts`, remises en cours conservées", async () => {
  m.business.referred_by = "parrain";
  m.base.tables.businesses.push({ id: "parrain", name: "P", stripe_subscription_id: "sub_p" });
  m.sub.discounts = ["di_existante"];
  m.event.mockReturnValue({
    type: "checkout.session.completed",
    data: { object: { subscription: "sub", payment_status: "paid", metadata: { business_id: "biz" } } },
  });
  expect((await webhook(req())).status).toBe(200);
  expect(m.subUpdate).toHaveBeenCalledWith("sub_p", {
    discounts: [{ discount: "di_existante" }, { coupon: "coupon_mois" }],
  });
  expect(m.business.referral_rewarded_at).toBeTruthy();
});
