import { describe, expect, it } from "vitest";
import { hasModule, hasComptoir, hasClickCollect } from "@/lib/auth";

describe("Essentiel et anciens droits", () => {
  it.each([
    ["essentiel", true, true, false], ["roue", true, false, false],
    ["fidelite", false, true, false], ["complet", true, true, true],
    ["comptoir", false, false, true],
  ])("%s conserve ses modules", (plan, wheel, loyalty, orders) => {
    const b = { plan: plan as string, subscription_status: "active" };
    expect(hasModule(b, "roue")).toBe(wheel);
    expect(hasModule(b, "fidelite")).toBe(loyalty);
    expect(hasComptoir(b)).toBe(orders);
    expect(hasClickCollect(b)).toBe(orders);
  });
  it("conserve les options explicites et l'essai", () => {
    const b = { plan: "essentiel", subscription_status: "active" };
    expect(hasComptoir({ ...b, order_tracking: true })).toBe(true);
    // Jamais hors essai, même si l'option est restée activée.
    expect(hasClickCollect({ ...b, click_collect: true })).toBe(false);
    expect(hasComptoir({ ...b, subscription_status: "trial" })).toBe(true);
    expect(hasClickCollect({ ...b, subscription_status: "trial" })).toBe(true);
  });
});
