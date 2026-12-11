// Signs in once with the test admin and saves the session for dashboard tests.
// Use a dedicated test admin on a staging project, never a production owner account.
import { expect, test as setup } from "@playwright/test";
import { ADMIN_STATE } from "./helpers";

setup("sign in as test admin", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.AUDIT_ADMIN_EMAIL!);
  await page.locator('input[name="password"]').fill(process.env.AUDIT_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.context().storageState({ path: ADMIN_STATE });
});
