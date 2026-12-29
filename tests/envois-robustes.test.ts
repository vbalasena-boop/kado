import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fausseBase } from "./fausse-base";

const m = vi.hoisted(() => ({
  base: null as any,
  prospect: vi.fn(async (_: any) => ({ ok: true })),
  lot: vi.fn(async (e: any[]) => e.length),
  push: vi.fn(async () => 1),
  mail: vi.fn(async (_: any) => ({ ok: true })),
}));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => m.base.client }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendPushToClients: m.push, sendPushToBusiness: vi.fn() }));
vi.mock("@/lib/prospection/verify-email", () => ({ verifyEmail: async () => "ok" }));
vi.mock("@/lib/prospection/sender", () => ({
  sendProspectEmail: m.prospect,
  finalizeBody: (b: string) => b,
}));
vi.mock("@/lib/email", async (original) => ({
  ...(await original<typeof import("@/lib/email")>()),
  sendBatch: m.lot,
  sendEmail: m.mail,
  getOwnerContact: async () => ({ email: null, businessName: null }),
}));

vi.stubEnv("PLAYER_COOKIE_SECRET", "secret-de-test");
vi.stubEnv("CRON_SECRET", "cron-de-test");

import { buildCampaignAudience } from "@/lib/campaigns";
import { runProspectionSend } from "@/lib/prospection/send-run";
import { unsubToken } from "@/lib/prospection/unsub";
import { GET as unsubscribe } from "@/app/api/prospection/unsubscribe/route";
import { GET as cron } from "@/app/api/cron/daily/route";

beforeEach(() => vi.clearAllMocks());

const lancerCron = async () =>
  (await cron(
    new NextRequest("https://example.test/api/cron/daily", {
      headers: { authorization: "Bearer cron-de-test" },
    })
  )).json();

describe("désinscription prospection", () => {
  const lien = () =>
    new NextRequest(
      `https://example.test/u?e=a%40example.test&t=${unsubToken("a@example.test")}`
    );
  it("n'annonce pas une désinscription non enregistrée", async () => {
    m.base = fausseBase({});
    m.base.panne("suppression_list", "upsert");
    expect(await (await unsubscribe(lien())).text()).toContain("Une erreur est survenue");
  });
  it("confirme quand elle est enregistrée", async () => {
    m.base = fausseBase({});
    expect(await (await unsubscribe(lien())).text()).toContain("bien désinscrit");
    expect(m.base.tables.suppression_list).toHaveLength(1);
  });
});

describe("envoi de prospection", () => {
  const base = () =>
    fausseBase({
      prospect_messages: [
        { id: "m1", channel: "email", status: "approved", body: "x", subject: "s", prospect_id: "p1",
          prospects: { email: "stop@example.test", status: "new" } },
      ],
      suppression_list: Array.from({ length: 1200 }, (_, i) => ({
        email: i === 1199 ? "stop@example.test" : `x${i}@example.test`,
      })),
    });
  it("respecte un désinscrit au-delà des 1 000 premières lignes", async () => {
    m.base = base();
    await runProspectionSend();
    expect(m.prospect).not.toHaveBeenCalled();
  });
  it("n'envoie rien si la liste des désinscrits est illisible", async () => {
    m.base = base();
    m.base.panne("suppression_list", "select");
    await expect(runProspectionSend()).rejects.toBeTruthy();
    expect(m.prospect).not.toHaveBeenCalled();
  });
});

describe("campagnes", () => {
  const commerce = { id: "b", name: "Test", slug: "t", status: "active", subscription_status: "active", campaigns_addon: true };
  const lead = (email: string, unsubscribed_at: string | null = null) => ({ business_id: "b", email, unsubscribed_at });

  it("lit plus de 1 000 contacts", async () => {
    m.base = fausseBase({ leads: Array.from({ length: 2300 }, (_, i) => lead(`c${i}@example.test`)) });
    expect(await buildCampaignAudience(m.base.client, "b")).toHaveLength(2300);
  });

  it("retire de l'envoi étalé un client désinscrit entre-temps", async () => {
    m.base = fausseBase({
      businesses: [commerce],
      leads: [lead("reste@example.test"), lead("parti@example.test", "2026-01-01")],
      campaigns: [{ id: "c", business_id: "b", subject: "s", body: "b", sent_at: null, pending_recipients: ["reste@example.test", "parti@example.test"] }],
    });
    await lancerCron();
    expect(m.lot.mock.calls[0][0].map((e: any) => e.to)).toEqual(["reste@example.test"]);
  });

  it("ne classe pas une campagne programmée quand la liste est illisible", async () => {
    m.base = fausseBase({
      businesses: [commerce],
      campaigns: [{ id: "c", business_id: "b", subject: "s", body: "b", channel: "both", sent_at: null, scheduled_for: "2020-01-01" }],
    });
    m.base.panne("leads", "select");
    const out = await lancerCron();
    expect(m.base.tables.campaigns[0].sent_at).toBeNull();
    expect(m.push).not.toHaveBeenCalled();
    expect(out.errors.join()).toContain("scheduled");
  });
});

it("tirage au sort : aucun gagnant annoncé si la reprogrammation échoue", async () => {
  const base = () => fausseBase({
    businesses: [{ id: "b", name: "Test", status: "active" }],
    wheel_configs: [{ business_id: "b", monthly_draw: true, draw_period_days: 30, draw_next_at: "2020-01-01T00:00:00.000Z" }],
    leads: [{ business_id: "b", email: "g@example.test", created_at: new Date().toISOString() }],
  });
  m.base = base();
  m.base.panne("wheel_configs", "update");
  await lancerCron();
  expect(m.mail).not.toHaveBeenCalled();
  m.base = base();
  await lancerCron();
  expect(m.mail).toHaveBeenCalledWith(expect.objectContaining({ to: "g@example.test" }));
});
