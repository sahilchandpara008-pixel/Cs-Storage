// `npm run audit:all`: every audit that can run here, then the consolidated report.
// Builds and starts the admin locally once (unless AUDIT_BASE_URL is set).
// A tool that is missing or fails is recorded and the rest still run.
// Exit code: 0 when every step ran (findings do not fail it), 1 if a step broke.
// AUDIT_SKIP=zap,db … skips steps.
import { spawnSync } from "node:child_process";
import { ROOT, baseUrl, LOCAL_URL, log, writeJson, REPORTS } from "./lib/common.mjs";
import { startAdmin } from "./serve-admin.mjs";
import { join } from "node:path";

const skip = new Set((process.env.AUDIT_SKIP ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const steps = [
  ["tests", "npx", ["playwright", "test", "-c", "audit/config/playwright.config.ts"]],
  ["performance", "node", ["audit/scripts/run-lighthouse.mjs"]],
  ["semgrep", "bash", ["audit/scripts/run-semgrep.sh"]],
  ["gitleaks", "bash", ["audit/scripts/run-gitleaks.sh"]],
  ["deps", "node", ["audit/scripts/run-npm-audit.mjs"]],
  ["db", "node", ["audit/scripts/run-db-audit.mjs"]],
  ["zap", "bash", ["audit/scripts/run-zap.sh", "baseline"]],
];

const server = baseUrl() === LOCAL_URL && !skip.has("serve") ? await startAdmin() : null;
const env = { ...process.env, AUDIT_SKIP_BUILD: "1" };
const results = [];
try {
  for (const [name, cmd, args] of steps) {
    if (skip.has(name)) { results.push({ step: name, status: "skipped" }); continue; }
    log(`── ${name} ──`);
    const t = Date.now();
    const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", env });
    // Playwright exits 1 when tests fail: that is a finding, not a broken step.
    const ok = r.status === 0 || (name === "tests" && r.status === 1);
    const missing = r.status === 127;
    results.push({ step: name, status: ok ? "ran" : missing ? "tool missing" : "error", exit: r.status, seconds: Math.round((Date.now() - t) / 1000) });
  }
} finally {
  server?.stop();
}
writeJson(join(REPORTS, "run-all.json"), { finishedAt: new Date().toISOString(), results });
spawnSync("node", ["audit/scripts/consolidate-report.mjs"], { cwd: ROOT, stdio: "inherit" });
console.table(results);
process.exit(results.some((r) => r.status === "error") ? 1 : 0);
