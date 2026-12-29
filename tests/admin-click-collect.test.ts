import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const m = vi.hoisted(() => ({ plan: "roue", update: vi.fn() }));
vi.mock("@/lib/admin-guard", () => ({ getAdminUser: async () => ({ id: "admin" }) }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan: m.plan }, error: null }) }) }),
      update: (p: unknown) => { m.update(p); return { eq: async () => ({ error: null }) }; },
    }),
  }),
}));
import { POST } from "@/app/api/admin/business/[id]/click-collect/route";

const call = (enable: boolean) =>
  POST(new NextRequest("http://localhost/x", { method: "POST", body: JSON.stringify({ enable }) }), {
    params: Promise.resolve({ id: "b1" }),
  });
beforeEach(() => m.update.mockReset());

it("refuse d'activer le click & collect sur Essentiel", async () => {
  m.plan = "essentiel";
  const res = await call(true);
  expect(res.status).toBe(409);
  expect((await res.json()).detail).toContain("Essentiel");
  expect(m.update).not.toHaveBeenCalled();
});
it("laisse désactiver sur Essentiel et activer sur les anciennes formules", async () => {
  m.plan = "essentiel";
  expect((await call(false)).status).toBe(200);
  m.plan = "roue";
  expect((await call(true)).status).toBe(200);
  expect(m.update.mock.calls).toEqual([[{ click_collect: false }], [{ click_collect: true }]]);
});
