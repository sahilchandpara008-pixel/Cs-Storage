// Buttons and links on the public site go where they should.
import { expect, test } from "@playwright/test";
import { isMobileWidth, targets } from "./helpers";

test("home: section links point at sections that exist", async ({ page }) => {
  await page.goto("/home");
  for (const id of ["backup", "security", "free"]) {
    await expect(page.locator(`#${id}`), `section #${id}`).toHaveCount(1);
  }
});

test("home: header menu opens and links to Privacy", async ({ page }) => {
  await page.goto("/home");
  if (isMobileWidth(page)) {
    await page.getByLabel("Menu").click();
    await page.locator("header details").getByRole("link", { name: "Privacy Policy" }).click();
  } else {
    await page.getByRole("banner").getByRole("link", { name: "Privacy", exact: true }).click();
  }
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.locator("h1").first()).toBeVisible();
});

test("home: 'Get the app' goes to the Play Store listing", async ({ page }) => {
  await page.goto("/home");
  const links = page.getByRole("banner").locator("a", { hasText: "Get the app" });
  await expect(links.first()).toHaveAttribute("href", /play\.google\.com\/store\/apps\/details\?id=/);
  // One copy is visible on every screen size (header button or mobile menu).
  if ((page.viewportSize()?.width ?? 1280) < 768) await page.getByLabel("Menu").click();
  await expect(links.filter({ visible: true })).toHaveCount(1);
});

test("internal links on public pages are not broken", async ({ page, request }) => {
  const seen = new Set<string>();
  for (const p of targets.publicPages) {
    await page.goto(p.path);
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => (a as HTMLAnchorElement).href));
    for (const href of hrefs) {
      const u = new URL(href);
      if (u.origin !== new URL(page.url()).origin) continue;
      u.hash = "";
      if (seen.has(u.href)) continue;
      seen.add(u.href);
      const res = await request.get(u.href, { maxRedirects: 5 });
      expect.soft(res.status(), `${u.pathname} linked from ${p.path}`).toBeLessThan(400);
    }
  }
});

test("unknown pages do not leak errors", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist-audit");
  expect(res?.status()).toBeLessThan(500);
  await expect(page.locator("body")).not.toContainText(/stack|at Object\.|TypeError/i);
});
