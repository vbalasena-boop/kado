import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fausseBase } from "./fausse-base";

const m = vi.hoisted(() => ({ base: null as any }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => m.base.client }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/admin-guard", () => ({ getAdminUser: async () => ({ id: "admin" }) }));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  getMyBusiness: async () => ({
    user: { id: "u" },
    business: { id: "b", name: "Test", slug: "t", plan: "complet", status: "active", subscription_status: "active" },
  }),
}));

import { POST as redeem } from "@/app/api/dashboard/redeem/route";
import { POST as stamp } from "@/app/api/dashboard/loyalty/stamp/route";
import { POST as products } from "@/app/api/dashboard/products/route";
import { GET as exporter } from "@/app/api/admin/prospection/export/route";
import { POST as vider } from "@/app/api/admin/prospection/clear-suppression/route";

const req = (body: unknown = {}) =>
  new NextRequest("https://example.test/api/x", { method: "POST", body: JSON.stringify(body) });

describe("caisse", () => {
  beforeEach(() => {
    m.base = fausseBase({
      wheel_configs: [{ business_id: "b", loyalty_enabled: true, loyalty_goal: 10 }],
      plays: [{ id: "p", business_id: "b", prize_code: "ABC", prize_label: "Café", created_at: new Date().toISOString(), redeemed_at: null }],
    });
  });

  it("panne de lecture → erreur, jamais « code introuvable »", async () => {
    m.base.panne("plays", "select");
    expect((await redeem(req({ code: "ABC", action: "check" }))).status).toBe(500);
    m.base.panne("loyalty_cards", "select");
    expect((await stamp(req({ query: "a@example.test" }))).status).toBe(500);
  });

  it("deux caisses en même temps : un seul cadeau remis", async () => {
    const reponses = await Promise.all([1, 2].map(() => redeem(req({ code: "ABC", action: "redeem" }))));
    const statuts = await Promise.all(reponses.map(async (r) => (await r.json()).status));
    expect(statuts.sort()).toEqual(["already", "redeemed"]);
  });
});

it("produit : une suppression en échec n'est pas annoncée comme réussie", async () => {
  m.base = fausseBase({ products: [{ id: "x", business_id: "b" }] });
  m.base.panne("products", "delete");
  expect((await products(req({ action: "delete", id: "x" }))).status).toBe(500);
});

describe("prospection (admin)", () => {
  it("l'export contient tous les prospects, au-delà de 1 000", async () => {
    m.base = fausseBase({ prospects: Array.from({ length: 1537 }, (_, i) => ({ name: `P${i}` })) });
    const csv = await (await exporter(new NextRequest("https://example.test/x"))).text();
    expect(csv.trim().split(/\r?\n/)).toHaveLength(1538);
  });

  it("vider la liste d'exclusion conserve les désinscrits", async () => {
    m.base = fausseBase({
      suppression_list: [{ email: "a", reason: "unsubscribed" }, { email: "b", reason: "bounced" }, { email: "c", reason: null }],
    });
    expect(await (await vider(req())).json()).toEqual({ ok: true, deleted: 2 });
    expect(m.base.tables.suppression_list.map((r: any) => r.email)).toEqual(["a"]);
  });
});
