// Playwright functional audit for the Flixvault admin panel and public site.
// Target: AUDIT_BASE_URL, or a local build of admin/ started automatically.
// Browsers: AUDIT_BROWSERS=chromium,firefox,webkit (default chromium).
import { defineConfig, devices, type Project } from "@playwright/test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const AUDIT = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.AUDIT_PORT ?? 3100);
const LOCAL = `http://127.0.0.1:${PORT}`;
const BASE = (process.env.AUDIT_BASE_URL ?? LOCAL).replace(/\/$/, "");
const browsers = (process.env.AUDIT_BROWSERS ?? "chromium").split(",").map((b) => b.trim());
const hasAdmin = Boolean(process.env.AUDIT_ADMIN_EMAIL && process.env.AUDIT_ADMIN_PASSWORD);

// Optional: a Chromium binary other than Playwright's own (e.g. a preinstalled one).
const chromiumLaunch = process.env.AUDIT_CHROMIUM_PATH
  ? { launchOptions: { executablePath: process.env.AUDIT_CHROMIUM_PATH } }
  : {};

const viewports: Record<string, Project[]> = {
  chromium: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"], ...chromiumLaunch } },
    { name: "chromium-tablet", use: { ...devices["iPad (gen 7)"], browserName: "chromium", ...chromiumLaunch } },
    { name: "chromium-mobile", use: { ...devices["Pixel 7"], ...chromiumLaunch } },
  ],
  firefox: [
    { name: "firefox-desktop", use: { ...devices["Desktop Firefox"] } },
    // Firefox has no mobile emulation; a narrow window checks the layout.
    { name: "firefox-mobile-width", use: { ...devices["Desktop Firefox"], viewport: { width: 390, height: 844 } } },
  ],
  webkit: [
    { name: "webkit-desktop", use: { ...devices["Desktop Safari"] } },
    { name: "webkit-tablet", use: { ...devices["iPad (gen 7)"] } },
    { name: "webkit-mobile", use: { ...devices["iPhone 14"] } },
  ],
};

const browserProjects = browsers.flatMap((b) => viewports[b] ?? []).map((p) => ({
  ...p,
  testIgnore: /auth\.setup\.ts/,
  dependencies: hasAdmin ? ["admin-login"] : [],
}));

export default defineConfig({
  testDir: join(AUDIT, "playwright", "tests"),
  outputDir: join(AUDIT, "screenshots", "playwright"),
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ["list"],
    ["html", { outputFolder: join(AUDIT, "reports", "playwright", "html"), open: "never" }],
    ["json", { outputFile: join(AUDIT, "reports", "playwright", "results.json") }],
  ],
  use: {
    baseURL: BASE,
    screenshot: "only-on-failure",
    // AUDIT_VIDEO=off where Playwright's ffmpeg is not installed.
    video: process.env.AUDIT_VIDEO === "off" ? "off" : "retain-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    ...(hasAdmin
      ? [{ name: "admin-login", testMatch: /auth\.setup\.ts/, use: { ...devices["Desktop Chrome"], ...chromiumLaunch } }]
      : []),
    ...browserProjects,
  ],
  webServer: process.env.AUDIT_BASE_URL
    ? undefined
    : {
        command: "node audit/scripts/serve-admin.mjs",
        cwd: join(AUDIT, ".."),
        url: `${LOCAL}/login`,
        reuseExistingServer: true,
        timeout: 300_000,
        stdout: "ignore",
        stderr: "pipe",
      },
});
