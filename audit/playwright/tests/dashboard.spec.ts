// Signed-in admin panel. Read-only: opens pages and menus, never saves,
// deletes, approves or sends anything. Needs AUDIT_ADMIN_EMAIL/PASSWORD.
import { expect, test } from "@playwright/test";
import { ADMIN_STATE, isMobileWidth, requireAdmin, targets, trackErrors } from "./helpers";

test.describe("admin dashboard", () => {
  requireAdmin();
  test.use({ storageState: ADMIN_STATE });

  for (const path of targets.protectedPages) {
    test(`page renders: ${path}`, async ({ page }) => {
      const errors = trackErrors(page);
      const res = await page.goto(path);
      // Owner-only pages may redirect a content admin to "/" with an error; both are fine.
      expect(res?.status()).toBeLessThan(500);
      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.getByText("This page could not load")).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test("navigation menu reaches the main sections", async ({ page }) => {
    await page.goto("/");
    if (isMobileWidth(page)) await page.getByRole("button", { name: /menu/i }).first().click();
    const nav = page.getByRole("navigation", { name: "Main navigation" }).first();
    for (const label of ["Channels", "Posts", "Users"]) {
      await nav.getByRole("link", { name: new RegExp(label, "i") }).first().click();
      await expect(page).toHaveURL(new RegExp(`/${label.toLowerCase()}`));
      if (isMobileWidth(page)) await page.getByRole("button", { name: /menu/i }).first().click();
    }
  });
});
