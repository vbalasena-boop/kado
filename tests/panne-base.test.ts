import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";

const m = vi.hoisted(() => ({ getUser: vi.fn(), rows: vi.fn(), insert: vi.fn(), del: vi.fn(), delUser: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/report", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true, clientIp: () => "ip" }));
vi.mock("@/lib/supabase/ssr", () => ({ createSSRClient: async () => ({ auth: { getUser: m.getUser } }) }));
vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => ({
    auth: { admin: { deleteUser: m.delUser } },
    from: () => {
      const q = {
        select: () => q, eq: () => q, limit: () => q,
        order: () => Object.assign(Promise.resolve(m.rows()), q),
        maybeSingle: async () => m.rows(),
        delete: () => { m.del(); return q; },
        insert: (p: unknown) => { m.insert(p); return q; },
      };
      return q;
    },
  }),
}));

import { getMyBusiness, ServiceUnavailableError } from "@/lib/auth";
import { merchantRoute } from "@/lib/api";
import { POST as onboarding } from "@/app/api/onboarding/route";
import { POST as supprimerCompte } from "@/app/api/dashboard/delete-account/route";

const panne = { data: null, error: { code: "57P03", message: "cannot connect" } };
const req = () => new NextRequest("http://localhost/api/x", { method: "POST", body: JSON.stringify({ name: "Café" }) });

beforeEach(() => {
  vi.clearAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: "u" } }, error: null });
  m.rows.mockReturnValue({ data: [], error: null });
});

describe("panne de la base ou de l'authentification", () => {
  it("ne confond pas une base en panne avec un compte sans commerce", async () => {
    m.rows.mockReturnValue(panne);
    await expect(getMyBusiness()).rejects.toBeInstanceOf(ServiceUnavailableError);
  });
  it("signale aussi une authentification injoignable", async () => {
    m.getUser.mockResolvedValue({ data: { user: null }, error: new AuthRetryableFetchError("down", 503) });
    await expect(getMyBusiness()).rejects.toBeInstanceOf(ServiceUnavailableError);
  });
  it("laisse un visiteur sans session et un nouveau compte suivre leur parcours", async () => {
    expect(await getMyBusiness()).toMatchObject({ user: { id: "u" }, business: null });
    m.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
    expect(await getMyBusiness()).toEqual({ user: null, business: null });
  });
  it("répond 503 sur les routes commerçant, sans exécuter le traitement", async () => {
    m.rows.mockReturnValue(panne);
    const handler = vi.fn();
    expect((await merchantRoute({ handler })(req())).status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });
  it("ne supprime rien si la liste des commerces est illisible", async () => {
    m.rows.mockReturnValue(panne);
    await expect(supprimerCompte(req())).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(m.del).not.toHaveBeenCalled();
    expect(m.delUser).not.toHaveBeenCalled();
  });
  it("ne crée pas un second commerce pendant une panne", async () => {
    m.rows.mockReturnValue(panne);
    expect((await onboarding(req())).status).toBe(503);
    expect(m.insert).not.toHaveBeenCalled();
  });
});
