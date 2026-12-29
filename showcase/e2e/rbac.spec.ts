import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

/** Runs in the page so the browser attaches the session cookie and Origin header. */
const createProject = (page: Page, csrf: boolean) =>
  page.evaluate(async (withCsrf) => {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json", ...(withCsrf ? { "x-bp-csrf": "1" } : {}) },
      body: JSON.stringify({ name: "x", mode: 1, theme: "orbital" }),
    });
    return { status: res.status, code: (await res.json()).error?.code as string };
  }, csrf);

test("signed-out users are redirected", async ({ page }) => {
  await page.goto("/app/settings/billing");
  await expect(page).toHaveURL(/\/login/);
});

test("viewer is gated in UI and API", async ({ page }) => {
  await login(page, "viewer");
  await expect(page.getByRole("navigation", { name: "Primary tabs" }).getByText("Settings")).toHaveCount(0);
  await page.goto("/app/settings/billing");
  await expect(page.getByText("Access restricted")).toBeVisible();
  expect((await createProject(page, true)).code).toBe("FORBIDDEN");
});

test("mutation without CSRF header is rejected", async ({ page }) => {
  await login(page, "owner");
  expect(await createProject(page, false)).toEqual({ status: 403, code: "CSRF_REJECTED" });
});
