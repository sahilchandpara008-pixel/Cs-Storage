// End-to-end journeys a real visitor and a real admin take.
import { expect, test } from "@playwright/test";
import { isMobileWidth, requireAdmin } from "./helpers";

test("visitor journey: website → privacy → delete-account form", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('a[href*="play.google.com"]').first()).toBeAttached();
  await expect(page.locator("h1").first()).toBeVisible();
  await page.goto("/privacy");
  await expect(page.locator("h1").first()).toBeVisible();
  await page.goto("/delete-account");
  await expect(page.locator('main form input[type="email"]').first()).toBeVisible();
  await page.goto("/d");
  await expect(page.locator("h1").first()).toBeVisible();
});

test("admin journey: sign in → dashboard → sections → sign out", async ({ page }) => {
  requireAdmin();
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.AUDIT_ADMIN_EMAIL!);
  await page.locator('input[name="password"]').fill(process.env.AUDIT_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
  for (const path of ["/channels", "/posts", "/users"]) {
    await page.goto(path);
    await expect(page.getByText("This page could not load")).toHaveCount(0);
  }
  if (isMobileWidth(page)) await page.getByRole("button", { name: /menu/i }).first().click();
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page).toHaveURL(/\/login|\/home|\/$/);
  await page.goto("/channels");
  await expect(page).toHaveURL(/\/login/);
});
