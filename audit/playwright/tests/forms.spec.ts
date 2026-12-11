// Public form validation. These tests never submit a complete, valid form,
// so no support request is ever created, whatever environment is targeted.
import { expect, test } from "@playwright/test";

const forms = [
  { path: "/delete-account", confirmError: "Please tick the box to confirm." },
  { path: "/report-content", confirmError: "Please tick the box to confirm the statement." },
];

for (const f of forms) {
  test.describe(`form ${f.path}`, () => {
    test("required fields block an empty submit", async ({ page }) => {
      await page.goto(f.path);
      const form = page.locator("main form").last();
      await form.getByRole("button").click();
      const invalid = await form.locator("input:invalid, textarea:invalid").count();
      expect(invalid).toBeGreaterThan(0);
      await expect(form.locator("p[role=alert]")).toHaveCount(0);
    });

    test("invalid email is rejected", async ({ page }) => {
      await page.goto(f.path);
      const email = page.locator('main form input[type="email"]').first();
      await email.fill("not-an-email");
      expect(await email.evaluate((e) => (e as HTMLInputElement).checkValidity())).toBe(false);
    });

    test("server refuses the request until the confirmation box is ticked", async ({ page }) => {
      await page.goto(f.path);
      const form = page.locator("main form").last();
      // Fill every required field, leave the confirmation unticked.
      for (const input of await form.locator("input[required], textarea[required]").all()) {
        const type = await input.getAttribute("type");
        await input.fill(type === "email" ? "audit@example.invalid" : type === "url" ? "https://example.invalid/x" : "audit test");
      }
      await form.getByRole("button").click();
      await expect(form.locator("p[role=alert]")).toHaveText(f.confirmError);
      // What the visitor typed is kept after the error.
      await expect(form.locator('input[type="email"]').first()).toHaveValue("audit@example.invalid");
    });
  });
}
