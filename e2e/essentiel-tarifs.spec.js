// À lancer par Claude sur un serveur de test ; aucune base nécessaire.
import { test, expect } from "@playwright/test";
for (const path of ["/tarifs", "/"]) {
  test(`${path} propose deux formules et Comptoir séparément`, async ({ page }) => {
    await page.goto(`${process.env.E2E_BASE_URL || "http://localhost:3100"}${path}`);
    const cards = page.locator(".v-plan");
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText("Essentiel");
    await expect(cards.nth(0)).toContainText("19");
    await expect(cards.nth(1)).toContainText("Complet");
    await expect(cards.nth(1)).toContainText("44");
    await expect(page.getByText(/Comptoir reste disponible à 19/)).toBeVisible();
    await expect(cards.nth(0).getByRole("link")).toHaveAttribute("href", "/login?signup=1");
  });
}
