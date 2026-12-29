// Ticket défilant de l'accueil ; aucune base nécessaire.
import { test, expect } from "@playwright/test";
const url = process.env.E2E_BASE_URL || "http://localhost:3100";

for (const viewport of [{ width: 390, height: 664 }, { width: 1440, height: 900 }]) {
  test(`le ticket suit le défilement en ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(url);
    const story = page.locator("[data-story]");
    const active = story.locator("li[data-active]");
    const box = await story.boundingBox();
    const steps = [[0.05, "scannent"], [0.35, "jouent"], [0.65, "gagnent"], [0.95, "reviennent"], [0.05, "scannent"]];
    for (const [p, text] of steps) {
      await page.evaluate((y) => window.scrollTo(0, y), box.y + p * (box.height - viewport.height));
      await expect(active).toHaveCount(1);
      await expect(active).toContainText(text);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("mouvement réduit : quatre étapes visibles, rien d'épinglé", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const steps = page.locator("[data-story] li");
  await expect(steps).toHaveCount(4);
  for (const step of await steps.all()) await expect(step).toHaveCSS("opacity", "1");
  await expect(page.locator("[data-story] > div")).toHaveCSS("position", "static");
});

test("sans JavaScript : tout le contenu est visible", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(url);
  await expect(page.locator("[data-story] > div")).toHaveCSS("position", "static");
  await expect(page.locator(".v-plan").first()).toHaveCSS("opacity", "1");
  await context.close();
});
