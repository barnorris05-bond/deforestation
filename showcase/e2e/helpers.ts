import { expect, type Page } from "@playwright/test";

export async function login(page: Page, role: "owner" | "admin" | "builder" | "analyst" | "viewer") {
  const password = process.env.SEED_PASSWORD;
  if (!password) throw new Error("SEED_PASSWORD is required for e2e login");
  await page.goto("/login");
  await page.getByLabel("Email").fill(`${role}@example.test`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app\/overview\/telemetry/);
}
