// Shared helpers for the audit scripts: paths, target URL, safety checks, Chrome.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const AUDIT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const ROOT = resolve(AUDIT_DIR, "..");
export const REPORTS = join(AUDIT_DIR, "reports");
export const CONFIG = join(AUDIT_DIR, "config");

export const targets = JSON.parse(readFileSync(join(CONFIG, "targets.json"), "utf8"));

// Hosts that are production. Active (attacking) scans are always refused here.
export const PRODUCTION_HOSTS = [
  ...targets.productionHosts,
  ...(process.env.AUDIT_PRODUCTION_HOSTS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
];

export const LOCAL_PORT = Number(process.env.AUDIT_PORT ?? 3100);
export const LOCAL_URL = `http://127.0.0.1:${LOCAL_PORT}`;

// The app under audit. Default: a local production build of admin/ (see serve-admin.mjs).
export function baseUrl() {
  return (process.env.AUDIT_BASE_URL ?? LOCAL_URL).replace(/\/$/, "");
}

export function isLocal(url) {
  const h = new URL(url).hostname;
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "host.docker.internal";
}

export function isProduction(url) {
  const h = new URL(url).hostname;
  return PRODUCTION_HOSTS.some((p) => h === p || h.endsWith(`.${p}`));
}

export function ensureDir(...parts) {
  const d = join(...parts);
  mkdirSync(d, { recursive: true });
  return d;
}

export function writeJson(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2));
}

export function readJson(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

// Chrome for Lighthouse: CHROME_PATH, else the browser Playwright installed.
export async function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.env.AUDIT_CHROMIUM_PATH) return process.env.AUDIT_CHROMIUM_PATH;
  const { chromium } = await import("@playwright/test");
  return chromium.executablePath();
}

export async function isUp(url) {
  try {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    return res.status > 0;
  } catch {
    return false;
  }
}

export function log(msg) {
  console.log(`[audit] ${msg}`);
}
