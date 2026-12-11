// Every public page loads, has a title and a heading, and runs without errors.
import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, targets, trackErrors } from "./helpers";

for (const p of targets.publicPages) {
  test(`public page loads: ${p.name} (${p.path})`, async ({ page }) => {
    const errors = trackErrors(page);
    const res = await page.goto(p.path);
    expect(res?.status(), `HTTP status of ${p.path}`).toBeLessThan(400);
    await expect(page).toHaveTitle(/\S/);
    await expect(page.locator("h1").first()).toBeVisible();
    await expectNoHorizontalScroll(page);
    expect(errors, "uncaught JavaScript errors").toEqual([]);
  });
}
