// Lighthouse audit of the pages in config/targets.json (lighthousePages).
// Writes HTML + JSON per page to audit/reports/lighthouse/ and a summary.json.
// Target: AUDIT_BASE_URL, or the local admin build (started if needed).
// Extra: AUDIT_LH_DESKTOP=1 also runs a desktop pass.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";
import config, { budgets, vitals } from "../config/lighthouse.config.mjs";
import { REPORTS, baseUrl, chromePath, ensureDir, log, targets, writeJson, LOCAL_URL } from "./lib/common.mjs";
import { startAdmin } from "./serve-admin.mjs";

const out = ensureDir(REPORTS, "lighthouse");
const base = baseUrl();
const server = base === LOCAL_URL ? await startAdmin({ rebuild: process.env.AUDIT_SKIP_BUILD !== "1" }) : null;

const chrome = await chromeLauncher.launch({
  chromePath: await chromePath(),
  chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});

const forms = process.env.AUDIT_LH_DESKTOP === "1" ? ["mobile", "desktop"] : ["mobile"];
const summary = { base, generatedAt: new Date().toISOString(), budgets, pages: [] };
try {
  for (const formFactor of forms) {
    for (const path of targets.lighthousePages) {
      const url = base + path;
      log(`lighthouse ${formFactor} ${url}`);
      const settings = formFactor === "desktop"
        ? { ...config.settings, formFactor, screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false } }
        : config.settings;
      const result = await lighthouse(url, { port: chrome.port, output: ["html", "json"], logLevel: "error" }, { ...config, settings });
      const slug = `${formFactor}-${path.replace(/\W+/g, "_").replace(/^_|_$/g, "") || "root"}`;
      writeFileSync(join(out, `${slug}.html`), result.report[0]);
      writeFileSync(join(out, `${slug}.json`), result.report[1]);
      const lhr = result.lhr;
      const scores = Object.fromEntries(Object.entries(lhr.categories).map(([k, c]) => [k, Math.round((c.score ?? 0) * 100)]));
      const metrics = Object.fromEntries(Object.keys(vitals).map((id) => [id, lhr.audits[id]?.numericValue ?? null]));
      // Failing audits with savings or a score below 0.9, grouped for the report.
      const failing = Object.values(lhr.audits)
        .filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== "informative" && a.scoreDisplayMode !== "notApplicable" && a.scoreDisplayMode !== "manual")
        .map((a) => ({
          id: a.id,
          title: a.title,
          score: a.score,
          displayValue: a.displayValue ?? "",
          category: Object.entries(lhr.categories).find(([, c]) => c.auditRefs.some((r) => r.id === a.id && r.weight > 0))?.[0]
            ?? Object.entries(lhr.categories).find(([, c]) => c.auditRefs.some((r) => r.id === a.id))?.[0] ?? "other",
          items: (a.details?.items ?? []).slice(0, 5).map((i) => i.url ?? i.node?.snippet ?? i.source?.url ?? i.label ?? "").filter(Boolean),
        }));
      summary.pages.push({ url, path, formFactor, report: `lighthouse/${slug}.html`, scores, metrics, failing, warnings: lhr.runWarnings });
      log(`  scores ${JSON.stringify(scores)}`);
    }
  }
} finally {
  await chrome.kill();
  server?.stop();
}
writeJson(join(out, "summary.json"), summary);
log(`lighthouse done → ${join(out, "summary.json")}`);
