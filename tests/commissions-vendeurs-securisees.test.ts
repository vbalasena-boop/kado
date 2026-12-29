import { beforeEach, describe, expect, it, vi } from "vitest";
import { COMMISSION_HOLD_DAYS, getAffiliateStats } from "@/lib/affiliates";

const state = vi.hoisted(() => ({
  event: {} as any,
  tables: {} as Record<string, any[]>,
  invoice: { parent: { subscription_details: { subscription: "sub_1" } } } as any,
  charge: {} as any,
  email: vi.fn(),
  payments: vi.fn(),
}));
function db() {
  return { from(table: string) {
    const filters: [string, unknown][] = [];
    let patch: any;
    const result = () => {
      const rows = (state.tables[table] ?? []).filter(r => filters.every(([k, v]) => r[k] === v));
      if (patch) rows.forEach(r => Object.assign(r, patch));
      return { data: rows, error: null };
    };
    const q: any = {
      select: () => q,
      update: (p: any) => { patch = p; return q; },
      eq: (k: string, v: unknown) => { filters.push([k, v]); return q; },
      maybeSingle: async () => ({ ...result(), data: result().data[0] ?? null }),
      then: (resolve: any) => Promise.resolve(result()).then(resolve),
    };
    return q;
  } } as any;
}
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => db() }));
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({
  webhooks: { constructEvent: () => state.event },
  invoicePayments: { list: state.payments },
  invoices: { retrieve: async () => state.invoice },
  charges: { retrieve: async () => state.charge },
}) }));
vi.mock("@/lib/email", () => ({ sendEmail: state.email, emailLayout: (v: any) => v.bodyHtml, getOwnerContact: vi.fn() }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
import { POST } from "@/app/api/billing/webhook/route";
const post = () => POST(new Request("http://localhost/api/billing/webhook", {
  method: "POST", body: "{}", headers: { "stripe-signature": "test" },
}) as any);
beforeEach(() => {
  process.env.STRIPE_WEBHOOK_SECRET = "test";
  process.env.ADMIN_EMAILS = "admin@example.test";
  state.email.mockReset();
  state.payments.mockReset().mockResolvedValue({ data: [] });
  state.invoice = { parent: { subscription_details: { subscription: "sub_1" } } };
  state.charge = { customer: "cus_1", amount: 2000, amount_refunded: 2000, invoice: "in_1" };
  state.event = { type: "charge.refunded", data: { object: state.charge } };
  state.tables = {
    businesses: [{ id: "b1", name: "Client", stripe_customer_id: "cus_1", subscription_status: "active", affiliate_id: "a1" }],
    affiliates: [{ id: "a1", name: "Vendeur" }],
    affiliate_commissions: [{ business_id: "b1", affiliate_id: "a1", status: "due", amount_cents: 2000 }],
  };
});
describe("commissions sécurisées", () => {
  it.each([59, 61])("exigibilité à %i jours", async days => {
    expect(COMMISSION_HOLD_DAYS).toBe(60);
    state.tables.affiliate_commissions[0].created_at = new Date(Date.now() - days * 864e5).toISOString();
    const stats = await getAffiliateStats(db(), "a1");
    expect(stats.exigibleCents).toBe(days === 61 ? 2000 : 0);
    expect(stats.pendingCents).toBe(days === 59 ? 2000 : 0);
  });
  it("annule le remboursement total et reste idempotent", async () => {
    expect((await post()).status).toBe(200);
    expect(state.tables.affiliate_commissions[0].status).toBe("canceled");
    const snapshot = JSON.stringify(state.tables);
    expect((await post()).status).toBe(200);
    expect(JSON.stringify(state.tables)).toBe(snapshot);
    expect(state.email).not.toHaveBeenCalled();
  });
  it("annule aussi avec les versions récentes de Stripe, sans charge.invoice", async () => {
    delete state.charge.invoice;
    state.charge.payment_intent = "pi_1";
    state.payments.mockResolvedValue({ data: [{ invoice: "in_1" }] });
    expect((await post()).status).toBe(200);
    expect(state.payments).toHaveBeenCalledWith(expect.objectContaining({ payment: { type: "payment_intent", payment_intent: "pi_1" } }));
    expect(state.tables.affiliate_commissions[0].status).toBe("canceled");
  });
  it("ignore le remboursement d'un paiement sans facture (commande, installation)", async () => {
    delete state.charge.invoice;
    state.charge.payment_intent = "pi_2";
    expect((await post()).status).toBe(200);
    expect(state.tables.affiliate_commissions[0].status).toBe("due");
  });
  it.each(["partial", "no_invoice", "not_subscription"])("ignore %s", async kind => {
    if (kind === "partial") state.charge.amount_refunded = 100;
    if (kind === "no_invoice") delete state.charge.invoice;
    if (kind === "not_subscription") state.invoice = {};
    expect((await post()).status).toBe(200);
    expect(state.tables.affiliate_commissions[0].status).toBe("due");
  });
  it.each(["charge.refunded", "charge.dispute.created"])("préserve paid et alerte pour %s", async type => {
    state.tables.affiliate_commissions[0].status = "paid";
    if (type === "charge.dispute.created") state.event = { type, data: { object: { charge: "ch_1" } } };
    expect((await post()).status).toBe(200);
    expect(state.tables.affiliate_commissions[0].status).toBe("paid");
    expect(state.email).toHaveBeenCalledWith(expect.objectContaining({ html: expect.stringMatching(/Vendeur.*Client.*20.00/s) }));
  });
  it("annule une commission due sur litige", async () => {
    state.event = { type: "charge.dispute.created", data: { object: { charge: "ch_1" } } };
    expect((await post()).status).toBe(200);
    expect(state.tables.affiliate_commissions[0].status).toBe("canceled");
  });
});
