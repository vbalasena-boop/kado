import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ insert: vi.fn(), prizes: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSessionUser: async () => ({ id: "user" }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/api", () => ({ publicRoute: ({ handler }: { handler: (args: { req: Request }) => Promise<Response> }) => (req: Request) => handler({ req }) }));
vi.mock("@/lib/prizes", () => ({ insertPrizes: m.prizes }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => ({ from: (table: string) => {
  const q = {
    select: () => q, eq: () => q, order: () => q, limit: () => q,
    maybeSingle: async () => ({ data: null }),
    insert: (p: unknown) => { m.insert(table, p); return q; },
    single: async () => ({ data: { id: "biz" }, error: null }),
  };
  return q;
} }) }));
import { POST } from "@/app/api/onboarding/route";
beforeEach(() => { vi.clearAllMocks(); m.prizes.mockResolvedValue({ error: null }); });
it.each(["essentiel", undefined])("inscription %s active jeux et fidélité", async (plan) => {
  const res = await POST(new Request("https://example.test/api/onboarding", { method: "POST", body: JSON.stringify({ name: "Café test", plan }) }) as never);
  expect(res.status).toBe(200);
  expect(m.insert).toHaveBeenCalledWith("businesses", expect.objectContaining({ plan: "essentiel" }));
  expect(m.insert).toHaveBeenCalledWith("wheel_configs", expect.objectContaining({ loyalty_enabled: true }));
  expect(m.prizes).toHaveBeenCalled();
});
