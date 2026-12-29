import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  business: { id: "biz", plan: "roue", stripe_customer_id: "cus", stripe_subscription_id: "sub" as string | null },
  items: [{ id: "addon", price: { id: "price_addon" } }, { id: "base", price: { id: "price_roue" } }],
  insert: vi.fn(), update: vi.fn(), create: vi.fn(), subUpdate: vi.fn(), event: vi.fn(),
}));
vi.mock("@/lib/admin-guard", () => ({ getAdminUser: async () => ({ id: "admin" }) }));
vi.mock("@/lib/auth", () => ({ getMyBusiness: async () => ({ business: m.business }), getSessionUser: async () => ({ email: "test@example.test" }) }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => ({ from: (table: string) => {
  let selected = "";
  const q = { update: (p: unknown) => { m.update(p); return q; }, eq: () => q, select: (columns: string) => { selected = columns; return q; }, insert: (p: unknown) => { m.insert(p); return { error: null }; }, maybeSingle: async () => ({ data: table === "affiliates" ? { id: "aff", active: true, commission_roue_cents: 500, commission_fidelite_cents: 700, commission_complet_cents: 900 } : selected.includes("affiliate_id") ? { id: "biz", plan: "essentiel", affiliate_id: "aff" } : { id: "biz", stripe_subscription_id: "sub" }, error: null }) };
  return q;
} }) }));
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({
  customers: { retrieve: async () => ({ id: "cus" }) },
  checkout: { sessions: { create: m.create } },
  subscriptions: { retrieve: async () => ({ id: "sub", customer: "cus", status: "active", metadata: {}, items: { data: m.items } }), update: m.subUpdate },
  webhooks: { constructEvent: m.event },
}) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(), emailLayout: vi.fn(), getOwnerContact: vi.fn() }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
function request(plan = "essentiel") {
  return new NextRequest("https://example.test/api/billing", { method: "POST", body: JSON.stringify({ plan }), headers: { "stripe-signature": "test" } });
}
beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks(); vi.unstubAllEnvs();
  vi.stubEnv("STRIPE_PRICE_ESSENTIEL", "price_essentiel");
  vi.stubEnv("STRIPE_PRICE_ROUE", "price_roue");
  vi.stubEnv("STRIPE_PRICE_ID", "legacy_fallback");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "test");
  m.items = [{ id: "addon", price: { id: "price_addon" } }, { id: "base", price: { id: "price_roue" } }];
  m.business.plan = "roue"; m.business.stripe_subscription_id = "sub";
  m.create.mockResolvedValue({ url: "https://checkout.test" });
});
it("checkout utilise uniquement le prix Essentiel et ses métadonnées", async () => {
  m.business.stripe_subscription_id = null;
  const { POST } = await import("@/app/api/billing/checkout/route");
  expect((await POST(request())).status).toBe(200);
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ line_items: [{ price: "price_essentiel", quantity: 1 }], subscription_data: { metadata: { business_id: "biz", plan: "essentiel" } } }));
});
it.each(["checkout", "change-plan"])("%s refuse Essentiel non configuré sans mutation", async (route) => {
  vi.stubEnv("STRIPE_PRICE_ESSENTIEL", "");
  const { POST } = route === "checkout" ? await import("@/app/api/billing/checkout/route") : await import("@/app/api/billing/change-plan/route");
  const res = await POST(request());
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "essentiel_price_not_configured" });
  expect(m.update).not.toHaveBeenCalled(); expect(m.create).not.toHaveBeenCalled(); expect(m.subUpdate).not.toHaveBeenCalled();
});
it("changement remplace la formule et préserve l'article option", async () => {
  const { POST } = await import("@/app/api/billing/change-plan/route");
  expect((await POST(request())).status).toBe(200);
  expect(m.subUpdate).toHaveBeenCalledWith("sub", expect.objectContaining({ items: [{ id: "base", price: "price_essentiel" }], metadata: { plan: "essentiel" } }));
});
it.each(["roue", "fidelite", "comptoir", "complet"])("webhook conserve ancien plan %s", async (plan) => {
  m.event.mockReturnValue({ type: "customer.subscription.updated", data: { object: { id: "sub", customer: "cus", status: "active", metadata: { business_id: "biz", plan }, items: { data: [] } } } });
  const { POST } = await import("@/app/api/billing/webhook/route");
  expect((await POST(request())).status).toBe(200);
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ plan }));
});
it("webhook identifie Essentiel par le prix même avec métadonnées anciennes", async () => {
  m.event.mockReturnValue({ type: "customer.subscription.updated", data: { object: { id: "sub", customer: "cus", status: "active", metadata: { business_id: "biz", plan: "roue" }, items: { data: [{ price: { id: "price_essentiel" } }] } } } });
  const { POST } = await import("@/app/api/billing/webhook/route");
  expect((await POST(request())).status).toBe(200);
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ plan: "essentiel" }));
});

it("commission Essentiel reprend le montant Fidélité sans le modifier", async () => {
  m.event.mockReturnValue({ type: "checkout.session.completed", data: { object: {
    subscription: "sub", payment_status: "paid", metadata: { business_id: "biz", plan: "essentiel" },
  } } });
  const { POST } = await import("@/app/api/billing/webhook/route");
  expect((await POST(request())).status).toBe(200);
  expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ plan: "essentiel", amount_cents: 700, affiliate_id: "aff" }));
});

it("admin peut passer un abonnement à Essentiel", async () => {
  const { POST } = await import("@/app/api/admin/business/[id]/plan/route");
  expect((await POST(request(), { params: Promise.resolve({ id: "biz" }) })).status).toBe(200);
  expect(m.subUpdate).toHaveBeenCalledWith("sub", expect.objectContaining({ items: [{ id: "base", price: "price_essentiel" }] }));
});
it("admin refuse Essentiel sans prix configuré", async () => {
  vi.stubEnv("STRIPE_PRICE_ESSENTIEL", "");
  const { POST } = await import("@/app/api/admin/business/[id]/plan/route");
  expect((await POST(request(), { params: Promise.resolve({ id: "biz" }) })).status).toBe(500);
  expect(m.update).not.toHaveBeenCalled();
  expect(m.subUpdate).not.toHaveBeenCalled();
});
it.each(["merchant", "admin"])("%s ne remplace jamais une option quand la formule est introuvable", async (role) => {
  m.items = [{ id: "addon", price: { id: "price_addon" } }];
  const res = role === "merchant"
    ? await (await import("@/app/api/billing/change-plan/route")).POST(request())
    : await (await import("@/app/api/admin/business/[id]/plan/route")).POST(request(), { params: Promise.resolve({ id: "biz" }) });
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "no_sub_item" });
  expect(m.update).not.toHaveBeenCalled();
  expect(m.subUpdate).not.toHaveBeenCalled();
});
