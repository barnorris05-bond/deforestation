import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("ten landing-to-app round trips leave no canvas or WebGL context warnings", async ({ page }) => {
  test.setTimeout(180_000);
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "warning" && message.type() !== "error") return;
    const text = message.text();
    if (/webgl|context lost|too many active/i.test(text)) problems.push(`console: ${text}`);
  });

  await login(page, "owner");
  for (let trip = 1; trip <= 10; trip += 1) {
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeAttached({ timeout: 30_000 });
    await page.getByRole("link", { name: /open (workspace|portal)/i }).first().click();
    await expect(page).toHaveURL(/\/app\/overview\/telemetry/, { timeout: 30_000 });
    await expect(page.locator("canvas")).toHaveCount(0);
  }
  expect(problems).toEqual([]);
});
