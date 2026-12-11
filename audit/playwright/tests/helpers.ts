import { expect, type Page, test } from "@playwright/test";
import targets from "../../config/targets.json" with { type: "json" };

export { targets };
export const ADMIN_STATE = "audit/.auth/admin.json";
export const hasAdmin = Boolean(process.env.AUDIT_ADMIN_EMAIL && process.env.AUDIT_ADMIN_PASSWORD);

// Collects uncaught page errors so a test can assert the page ran cleanly.
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page is wider than the screen (horizontal scroll)").toBeLessThanOrEqual(1);
}

// Tests that need a signed-in admin are skipped unless credentials are given.
export function requireAdmin() {
  test.skip(!hasAdmin, "set AUDIT_ADMIN_EMAIL and AUDIT_ADMIN_PASSWORD (a staging/test admin) to run");
}

export const isMobileWidth = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
