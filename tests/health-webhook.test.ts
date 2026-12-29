import { expect, it } from "vitest";
import { checkStripeWebhook, STRIPE_EVENTS } from "@/lib/health";

const hook = (enabled_events: string[], status = "enabled") => ({
  status, enabled_events, url: "https://kado-app.fr/api/billing/webhook",
});

it("valide un webhook complet ou abonné à tout", () => {
  expect(checkStripeWebhook([hook(STRIPE_EVENTS)]).ok).toBe(true);
  expect(checkStripeWebhook([hook(["*"])]).ok).toBe(true);
});
it("nomme les événements manquants", () => {
  const r = checkStripeWebhook([hook(STRIPE_EVENTS.filter((e) => !e.startsWith("charge.")))]);
  expect(r.ok).toBe(false);
  expect(r.detail).toContain("charge.refunded, charge.dispute.created");
});
it("ne mélange pas les événements de deux webhooks (plateforme et Connect)", () => {
  const r = checkStripeWebhook([hook(STRIPE_EVENTS.slice(0, 5)), hook(["account.updated", "charge.dispute.created"])]);
  expect(r.detail).toContain("charge.dispute.created");
});
it("refuse un webhook absent ou désactivé", () => {
  expect(checkStripeWebhook([]).ok).toBe(false);
  expect(checkStripeWebhook([hook(["*"], "disabled")]).ok).toBe(false);
});
