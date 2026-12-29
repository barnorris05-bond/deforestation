import { expect, test } from "@playwright/test";

test("landing scrolls end to end without page errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeGreaterThan((page.viewportSize()?.height ?? 0) * 4);
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    await page.mouse.wheel(0, height * 0.25);
    await expect
      .poll(() => page.evaluate(() => window.scrollY / (document.documentElement.scrollHeight - innerHeight)))
      .toBeGreaterThan(fraction - 0.3);
  }
  expect(errors).toEqual([]);
});

test("reduced motion still renders content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
});

test("leaving the landing page removes its canvas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /open (workspace|portal)/i }).first().click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator("canvas")).toHaveCount(0);
});
