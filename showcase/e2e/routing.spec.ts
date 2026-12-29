import { expect, test } from "@playwright/test";
import { login } from "./helpers";
import { NAVIGATION } from "../src/config/navigationConfig";

test("owner can open all 24 views", async ({ page }) => {
  await login(page, "owner");
  for (const tab of NAVIGATION) {
    for (const sub of tab.subtabs) {
      await page.goto(`/app/${tab.id}/${sub.id}`);
      await expect(page.getByRole("heading", { level: 1, name: sub.label })).toBeVisible();
    }
  }
});

test("alias URL, back button and drawer state", async ({ page }) => {
  await login(page, "owner");
  await page.goto("/app?tab=agents&sub=catalog&q=outbound");
  await expect(page).toHaveURL("/app/agents/catalog?q=outbound");
  await page.getByRole("cell", { name: "pipeline-outbound-core" }).click();
  await expect(page).toHaveURL(/item=pipeline-outbound-core/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("command palette and keyboard chords", async ({ page }) => {
  await login(page, "owner");
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Jump to a view, skill or repo").fill("run queue");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/app/agents/runs");
  await page.locator("#app-content").focus();
  await page.keyboard.press("g");
  await page.keyboard.press("s");
  await expect(page).toHaveURL("/app/signals/timeline");
  await page.keyboard.press("]");
  await expect(page).toHaveURL("/app/signals/diff");
});
