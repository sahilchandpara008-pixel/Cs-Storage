// Login, access control and registration exposure. Never uses real credentials.
import { expect, test } from "@playwright/test";
import { targets } from "./helpers";

test.describe("signed-out access control", () => {
  for (const path of [...targets.protectedPages, "/studio-bca9fabd"]) {
    test(`protected page sends visitors to login: ${path}`, async ({ page }) => {
      await page.goto(path);
      if (path === "/") {
        // Visitors see the public website at "/".
        await expect(page.locator('a[href*="play.google.com"]').first()).toBeAttached();
      } else {
        await expect(page).toHaveURL(/\/login/);
      }
      await expect(page.getByText("Sign out")).toHaveCount(0);
    });
  }
});

test.describe("login form", () => {
  test("empty form is blocked by validation", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login$/);
    const valid = await page.locator('input[name="email"]').evaluate((e) => (e as HTMLInputElement).checkValidity());
    expect(valid).toBe(false);
  });

  test("malformed email is rejected before submit", async ({ page }) => {
    await page.goto("/login");
    await page.locator('input[name="email"]').fill("not-an-email");
    await page.locator('input[name="password"]').fill("x");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("password field hides input and has autocomplete hints", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('input[name="password"]')).toHaveAttribute("type", "password");
    await expect(page.locator('input[name="password"]')).toHaveAttribute("autocomplete", "current-password");
    await expect(page.locator('input[name="email"]')).toHaveAttribute("autocomplete", "email");
  });

  test("wrong credentials show a generic error", async ({ page }) => {
    await page.goto("/login");
    await page.locator('input[name="email"]').fill("audit-no-such-user@example.invalid");
    await page.locator('input[name="password"]').fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/error=invalid/);
    await expect(page.locator("p[role=alert]")).toHaveText("Wrong email or password.");
  });

  test("error parameter cannot inject markup", async ({ page }) => {
    await page.goto("/login?error=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E");
    await expect(page.locator("img[src='x']")).toHaveCount(0);
    await expect(page.locator("p[role=alert]")).toHaveText("Sign-in failed.");
  });
});

test("admin registration is not publicly exposed", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: /sign up|register|create account/i })).toHaveCount(0);
  for (const path of ["/signup", "/register"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
});
