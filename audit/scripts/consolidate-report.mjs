// Consolidates every audit tool's output into one report:
//   audit/reports/audit-report.{md,html,json}
// Reads whatever is present (tools that did not run are listed as "not run"),
// normalises findings, applies audit/config/triage.json, removes duplicates,
// and never includes secret values.
import { execSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { CONFIG, REPORTS, ROOT, readJson, writeJson, log } from "./lib/common.mjs";

const SEV = ["critical", "high", "medium", "low", "info"];
const findings = [];
const tools = {};
const add = (f) => findings.push({ status: "confirmed", ...f });

// ---------------------------------------------------------------- Playwright
{
  const pw = readJson(join(REPORTS, "playwright", "results.json"));
  if (!pw) tools.playwright = { ran: false };
  else {
    const s = pw.stats ?? {};
    tools.playwright = { ran: true, passed: s.expected ?? 0, failed: s.unexpected ?? 0, flaky: s.flaky ?? 0, skipped: s.skipped ?? 0, report: "playwright/html/index.html" };
    const failed = new Map();
    const walk = (suite, path = []) => {
      for (const sp of suite.specs ?? []) {
        for (const t of sp.tests ?? []) {
          const last = t.results?.[t.results.length - 1];
          if (t.status !== "unexpected" || !last) continue;
          const key = `${sp.file}::${[...path, sp.title].join(" › ")}`;
          const entry = failed.get(key) ?? { file: sp.file, line: sp.line, title: [...path, sp.title].join(" › "), projects: [], error: "", attachments: [] };
          entry.projects.push(t.projectName);
          entry.error ||= (last.error?.message ?? "").replace(/\x1b\[[0-9;]*m/g, "").split("\n").slice(0, 6).join("\n");
          for (const a of last.attachments ?? []) if (a.path && a.name === "screenshot") entry.attachments.push(relative(ROOT, a.path));
          failed.set(key, entry);
        }
      }
      for (const child of suite.suites ?? []) walk(child, child.title && !child.title.endsWith(".ts") ? [...path, child.title] : path);
    };
    for (const suite of pw.suites ?? []) walk(suite);
    for (const f of failed.values()) {
      const security = /access control|login|inject|registration/i.test(f.title);
      add({
        tool: "playwright", rule: f.title, category: security ? "security" : "functional",
        severity: security ? "high" : "medium",
        title: `Functional test failed: ${f.title}`,
        location: `audit/playwright/tests/${f.file}:${f.line} (${f.projects.join(", ")})`,
        explanation: "An automated user-journey test did not behave as expected.",
        evidence: f.error + (f.attachments.length ? `\nScreenshot: ${f.attachments[0]}` : ""),
        impact: security ? "Access control or login behaviour may be broken for real users." : "Users may hit a broken page, button or form.",
        recommendation: "Open the HTML test report and the failure screenshot/trace, reproduce in a browser, and fix the page or update the test if the behaviour changed on purpose.",
        retest: `npx playwright test -c audit/config/playwright.config.ts -g "${f.title.split(" › ").pop().replace(/"/g, '\\"')}"`,
      });
    }
  }
}

// ---------------------------------------------------------------- Lighthouse
{
  const lh = readJson(join(REPORTS, "lighthouse", "summary.json"));
  if (!lh) tools.lighthouse = { ran: false };
  else {
    const { budgets, vitals } = await import("../config/lighthouse.config.mjs");
    tools.lighthouse = { ran: true, pages: lh.pages.map((p) => ({ path: p.path, formFactor: p.formFactor, scores: p.scores, report: p.report })) };
    const catMap = { performance: "performance", accessibility: "accessibility", seo: "seo", "best-practices": "performance" };
    for (const p of lh.pages) {
      for (const [cat, min] of Object.entries(budgets)) {
        const score = p.scores[cat];
        if (score === undefined || score >= min) continue;
        add({
          tool: "lighthouse", rule: `score-${cat}`, category: catMap[cat], severity: score < min - 20 ? "high" : "medium",
          title: `${cat} score ${score} is below the target of ${min}`,
          location: `${p.path} (${p.formFactor})`,
          explanation: `Lighthouse ${cat} score for this page is under the agreed budget in audit/config/lighthouse.config.mjs.`,
          evidence: `Score ${score}/100. Report: audit/reports/${p.report}`,
          impact: cat === "seo" ? "Lower search visibility." : cat === "accessibility" ? "Some users (screen readers, keyboard, low vision) may not be able to use the page." : "Slower or less reliable experience.",
          recommendation: "Fix the failing audits listed for this page below (and in the Lighthouse HTML report).",
          retest: "npm run audit:performance",
        });
      }
      for (const [id, v] of Object.entries(vitals)) {
        const val = p.metrics?.[id];
        if (val == null || val <= v.good) continue;
        add({
          tool: "lighthouse", rule: id, category: "performance", severity: val > v.good * 2 ? "high" : "medium",
          title: `${v.label} slower than the "good" threshold`,
          location: `${p.path} (${p.formFactor})`,
          explanation: `Core Web Vital / loading metric over Google's "good" threshold of ${v.good}${v.unit}.`,
          evidence: `${Math.round(val * 100) / 100}${v.unit} (lab, simulated mobile 4G)`,
          impact: "Slower perceived loading; affects search ranking for Core Web Vitals.",
          recommendation: "See the Lighthouse report's Diagnostics/Opportunities for this page.",
          retest: "npm run audit:performance",
        });
      }
    }
    // Individual failing audits, merged across pages.
    const byAudit = new Map();
    for (const p of lh.pages) for (const a of p.failing) {
      const e = byAudit.get(a.id) ?? { ...a, pages: [], items: new Set() };
      e.pages.push(`${p.path} (${p.formFactor})`);
      a.items.forEach((i) => e.items.add(i));
      byAudit.set(a.id, e);
    }
    for (const a of byAudit.values()) {
      const cat = catMap[a.category] ?? "performance";
      add({
        tool: "lighthouse", rule: a.id, category: cat,
        severity: cat === "accessibility" && a.score === 0 ? "medium" : "low",
        title: a.title,
        location: a.pages.join(", "),
        explanation: `Lighthouse audit "${a.id}" (${a.category}) did not pass.`,
        evidence: [a.displayValue, ...[...a.items].slice(0, 4)].filter(Boolean).join("\n") || `score ${a.score}`,
        impact: cat === "accessibility" ? "Harder or impossible to use with assistive technology." : cat === "seo" ? "Search engines may index or present the page poorly." : "Slower loading or wasted bandwidth.",
        recommendation: `See https://developer.chrome.com/docs/lighthouse/ (audit id: ${a.id}) and the page's Lighthouse HTML report.`,
        retest: "npm run audit:performance",
      });
    }
  }
}

// ---------------------------------------------------------------- Semgrep
{
  const sg = readJson(join(REPORTS, "semgrep", "semgrep.json"));
  if (!sg) tools.semgrep = { ran: false };
  else {
    tools.semgrep = { ran: true, results: sg.results.length, parseErrors: (sg.errors ?? []).length };
    const sevMap = { ERROR: "high", WARNING: "medium", INFO: "low" };
    const groups = new Map();
    for (const r of sg.results) {
      const rule = r.check_id.split(".").pop();
      const g = groups.get(rule) ?? { rule, fullRule: r.check_id, r, locations: [] };
      g.locations.push(`${r.path}:${r.start.line}`);
      groups.set(rule, g);
    }
    for (const g of groups.values()) {
      const m = g.r.extra.metadata ?? {};
      const secret = /secret|api-key|oauth|token|password/i.test(g.rule);
      add({
        tool: "semgrep", rule: g.rule, category: "security",
        severity: sevMap[g.r.extra.severity] ?? "low",
        status: m.confidence === "LOW" || m.review ? "potential" : "confirmed",
        title: (g.r.extra.message.split(/(?<=\.)\s/)[0] || g.rule).slice(0, 140),
        location: g.locations.slice(0, 12).join(", ") + (g.locations.length > 12 ? ` … +${g.locations.length - 12} more` : ""),
        explanation: g.r.extra.message,
        evidence: `Rule ${g.fullRule}${m.cwe ? ` (${[].concat(m.cwe)[0]})` : ""}, ${g.locations.length} location(s).` + (secret ? " Matched value not shown." : `\n${(g.r.extra.lines ?? "").trim().slice(0, 200)}`),
        impact: m.impact ? `Impact rated ${m.impact} by the rule author.` : "See explanation.",
        recommendation: (m.references ?? m.source ? `See ${[].concat(m.references ?? m.source)[0]}. ` : "") + (g.r.extra.fix ? `Suggested fix: ${g.r.extra.fix}` : "Review each location and fix or record a triage decision."),
        retest: "npm run audit:semgrep",
        paths: g.locations.map((l) => l.split(":")[0]),
      });
    }
  }
}

// ---------------------------------------------------------------- Gitleaks
{
  const hist = readJson(join(REPORTS, "gitleaks", "history.json"));
  const tree = readJson(join(REPORTS, "gitleaks", "worktree.json"));
  if (!hist && !tree) tools.gitleaks = { ran: false };
  else {
    tools.gitleaks = { ran: true, history: hist?.length ?? 0, worktree: tree?.length ?? 0 };
    const groups = new Map();
    for (const [where, list] of [["Git history", hist ?? []], ["current files", tree ?? []]]) {
      for (const f of list) {
        const k = `${f.RuleID}::${f.File}`;
        const g = groups.get(k) ?? { rule: f.RuleID, file: f.File, desc: f.Description, lines: new Set(), commits: new Set(), where: new Set(), first: f.Date };
        g.lines.add(f.StartLine); if (f.Commit) g.commits.add(f.Commit.slice(0, 8)); g.where.add(where);
        if (f.Date && (!g.first || f.Date < g.first)) g.first = f.Date;
        groups.set(k, g);
      }
    }
    const critical = /keystore|signing|supabase|private-key|service/i;
    for (const g of groups.values()) {
      add({
        tool: "gitleaks", rule: g.rule, category: "secrets",
        severity: critical.test(g.rule) ? "critical" : "high",
        title: `Secret committed to the repository: ${g.desc || g.rule}`,
        location: `${g.file}${[...g.lines].filter(Boolean).length ? `:${[...g.lines].filter(Boolean).join(",")}` : ""}`,
        explanation: `Gitleaks rule "${g.rule}" matched in ${[...g.where].join(" and ")}. The repository is public, so anything committed (including in old commits) should be treated as exposed.`,
        evidence: `Value: REDACTED. ${g.commits.size ? `Commits: ${[...g.commits].slice(0, 5).join(", ")}. ` : ""}${g.first ? `First seen ${g.first.slice(0, 10)}.` : ""}`,
        impact: /keystore|signing/i.test(g.rule)
          ? "Anyone can sign an APK with the app's signing key and publish it as an 'update' that installs over the real app on users' phones (for sideloaded APKs)."
          : "The credential can be used by anyone who reads the repository.",
        recommendation: /keystore|signing/i.test(g.rule)
          ? "Generate a new upload/signing key, store the keystore and passwords as GitHub Actions secrets (base64 keystore) and read them from environment variables in build.gradle.kts; remove the file from the repo and purge it from history (git filter-repo). For Play, use Play App Signing with a separate upload key."
          : "Rotate/revoke the credential first, then move it to a secret store (GitHub/Vercel/Supabase secrets) and purge it from Git history.",
        retest: "npm run audit:gitleaks",
        paths: [g.file],
      });
    }
  }
}

// ---------------------------------------------------------------- ZAP
{
  const z = ["baseline", "active"].map((m) => [m, readJson(join(REPORTS, "zap", `zap-${m}.json`))]).filter(([, d]) => d);
  if (!z.length) tools.zap = { ran: false };
  else {
    tools.zap = { ran: true, modes: z.map(([m, d]) => ({ mode: m, target: d.site?.[0]?.["@name"], alerts: d.site?.reduce((n, s) => n + s.alerts.length, 0) })) };
    const risk = { 3: "high", 2: "medium", 1: "low", 0: "info" };
    const seen = new Set();
    for (const [mode, d] of z) for (const site of d.site ?? []) for (const a of site.alerts) {
      if (seen.has(a.pluginid)) continue;
      seen.add(a.pluginid);
      const strip = (s) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      add({
        tool: "zap", rule: a.pluginid, category: "security",
        severity: risk[a.riskcode] ?? "low",
        status: a.confidence === "1" || a.confidence === "0" ? "potential" : "confirmed",
        title: a.name,
        location: [...new Set(a.instances.map((i) => i.uri))].slice(0, 6).join(", ") + (a.instances.length > 6 ? ` … (${a.count} instances)` : ""),
        explanation: strip(a.desc),
        evidence: `ZAP ${mode} scan, rule ${a.pluginid}, confidence ${a.confidence === "3" ? "high" : a.confidence === "2" ? "medium" : "low"}. ${strip(a.instances[0]?.evidence) ? `Example: ${strip(a.instances[0].evidence).slice(0, 160)}` : ""}${a.cweid && a.cweid !== "-1" ? ` CWE-${a.cweid}.` : ""}`,
        impact: strip(a.otherinfo) || "See explanation.",
        recommendation: strip(a.solution) + (/header|clickjack|x-powered/i.test(a.name) ? " In this app: add the header in admin/next.config.ts → headers() (e.g. Content-Security-Policy, X-Frame-Options: DENY / frame-ancestors 'none', X-Content-Type-Options: nosniff, poweredByHeader: false)." : ""),
        retest: `npm run audit:zap${mode === "active" ? ":active" : ""}`,
      });
    }
  }
}

// ---------------------------------------------------------------- Database
{
  const local = readJson(join(REPORTS, "database", "local.json"));
  const adv = ["security", "performance"].map((k) => readJson(join(REPORTS, "database", `advisors-${k}.json`))).filter(Boolean);
  tools.database = { ran: Boolean(local || adv.length), local: local ? { migrations: local.migrations_applied, repoTestsPassed: local.repo_db_tests_passed, skipped: local.skipped } : null, advisors: adv.map((a) => a.source) };
  const advNames = new Set(adv.flatMap((a) => a.lints.map((l) => l.name)));
  const retestDb = "npm run audit:db";
  const advLevel = { ERROR: "high", WARN: "medium", INFO: "low" };
  const advGroups = new Map();
  for (const a of adv) for (const l of a.lints) {
    const g = advGroups.get(l.name) ?? { ...l, findings: [] };
    g.findings.push(...l.findings);
    advGroups.set(l.name, g);
  }
  for (const l of advGroups.values()) {
    const sec = (l.categories ?? []).includes("SECURITY");
    const objects = [...new Set(l.findings.map((f) => f.metadata?.name ?? (f.detail.match(/`(?:public\.)?([\w.]+)/)?.[1]) ?? "").filter(Boolean))];
    add({
      tool: "supabase-advisor", rule: l.name, category: "database",
      severity: l.name === "auth_leaked_password_protection" ? "medium" : advLevel[l.level] ?? "low",
      status: sec && l.level !== "ERROR" ? "potential" : "confirmed",
      title: `${l.title} (${l.findings.length})`,
      location: objects.length ? objects.slice(0, 15).join(", ") + (objects.length > 15 ? ` … +${objects.length - 15}` : "") : "Supabase project settings",
      explanation: l.description ?? l.findings[0]?.detail ?? "",
      evidence: `Supabase ${sec ? "Security" : "Performance"} Advisor, live project. e.g. ${(l.findings[0]?.detail ?? "").replace(/\\`/g, "`").slice(0, 220)}`,
      impact: sec ? "Data or functions may be reachable by more users than intended." : "Slower queries as tables grow.",
      recommendation: `Follow ${l.remediation}. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.`,
      retest: `${retestDb}  (or Supabase dashboard → Advisors)`,
    });
  }
  if (local && !local.skipped) {
    if (local.migration_error) add({ tool: "db-local", rule: "migration-error", category: "database", severity: "high", title: "Migrations do not apply cleanly to an empty database", location: local.migration_error.split(":")[0], explanation: "Applying supabase/migrations in order to a fresh Postgres failed.", evidence: local.migration_error, impact: "A new environment (staging, disaster recovery) cannot be rebuilt from the repository.", recommendation: "Fix the failing migration so the history replays from scratch.", retest: retestDb });
    if (local.repo_db_tests_passed === false) add({ tool: "db-local", rule: "repo-db-tests", category: "database", severity: "high", title: "Repository RLS/behaviour tests fail", location: "supabase/tests/", explanation: "supabase/tests/run_tests.sh did not pass.", evidence: local.repo_db_test_errors ?? "", impact: "A Row Level Security rule may not behave as designed.", recommendation: "Run supabase/tests/run_tests.sh and fix the failing assertion.", retest: "bash supabase/tests/run_tests.sh" });
    for (const t of local.tables_without_rls ?? []) add({ tool: "db-local", rule: "rls_disabled_in_public", category: "database", severity: t.anon_select || t.anon_write ? "critical" : "high", title: `Row Level Security is off for public.${t.table}`, location: `public.${t.table}`, explanation: "Tables in the public schema are reachable through the Data API; without RLS every row is readable/writable by any role with table privileges.", evidence: `anon SELECT: ${t.anon_select}, anon write: ${t.anon_write}, authenticated SELECT: ${t.auth_select}`, impact: "Full read/write of this table by anyone with the publishable key.", recommendation: `Add "alter table public.${t.table} enable row level security;" plus the needed policies in a new migration.`, retest: retestDb });
    for (const fn of local.secdef_without_search_path ?? []) add({ tool: "db-local", rule: "function_search_path_mutable", category: "database", severity: "medium", title: `SECURITY DEFINER function without a fixed search_path: ${fn}`, location: `public.${fn}`, explanation: "A SECURITY DEFINER function that resolves names through the caller's search_path can be tricked into calling attacker-defined objects.", evidence: "proconfig has no search_path", impact: "Privilege escalation in some setups.", recommendation: "Add `set search_path = ''` (or `public, pg_temp`) to the function definition.", retest: retestDb });
    for (const v of local.views_without_security_invoker ?? []) add({ tool: "db-local", rule: "security_definer_view", category: "database", severity: "high", title: `View public.${v} bypasses RLS (no security_invoker)`, location: `public.${v}`, explanation: "Views run with the owner's rights unless security_invoker is set, so RLS on underlying tables is skipped.", evidence: "reloptions lacks security_invoker=true and anon/authenticated can SELECT", impact: "Rows hidden by RLS may be readable through the view.", recommendation: `alter view public.${v} set (security_invoker = true);`, retest: retestDb });
    for (const p of local.permissive_true_policies ?? []) add({ tool: "db-local", rule: "permissive_true_policy", category: "database", severity: "medium", status: "potential", title: `Policy ${p.policy} on public.${p.table} allows every row (${p.cmd})`, location: `public.${p.table}`, explanation: "The policy condition is literally true for a client role.", evidence: `roles ${p.roles}, using ${p.using}, with check ${p.with_check}`, impact: "All rows readable/writable by that role; fine only for intentionally public data.", recommendation: "Confirm the data is meant to be public or tighten the policy.", retest: retestDb });
    if (!advNames.has("rls_enabled_no_policy") && local.rls_without_policies?.length) add({ tool: "db-local", rule: "rls_enabled_no_policy", category: "database", severity: "info", status: "potential", title: `RLS enabled with no policies (${local.rls_without_policies.length} tables)`, location: local.rls_without_policies.join(", "), explanation: "Client roles can read nothing; only service role / SECURITY DEFINER functions reach these tables. Usually intended.", evidence: "pg_policies has no rows for these tables", impact: "None if intended.", recommendation: "Confirm intent.", retest: retestDb });
    if (!advNames.has("unindexed_foreign_keys") && local.unindexed_foreign_keys?.length) add({ tool: "db-local", rule: "unindexed_foreign_keys", category: "database", severity: "low", title: `Foreign keys without an index (${local.unindexed_foreign_keys.length})`, location: local.unindexed_foreign_keys.map((f) => `${f.table}.${f.columns}`).slice(0, 15).join(", "), explanation: "Joins and cascading deletes on these columns scan the whole table.", evidence: "No index whose leading columns match the foreign key", impact: "Slower queries and deletes as tables grow.", recommendation: "create index concurrently on <table> (<column>); in a new migration for the busy tables.", retest: retestDb });
    if (!advNames.has("no_primary_key") && local.tables_without_primary_key?.length) add({ tool: "db-local", rule: "no_primary_key", category: "database", severity: "low", title: "Tables without a primary key", location: local.tables_without_primary_key.join(", "), explanation: "Rows cannot be uniquely addressed; replication and some tools need a key.", evidence: "No primary key constraint", impact: "Operational/performance.", recommendation: "Add a primary key.", retest: retestDb });
    if (local.public_storage_buckets?.length) add({ tool: "db-local", rule: "public_storage_buckets", category: "database", severity: "info", status: "potential", title: `Public storage buckets: ${local.public_storage_buckets.join(", ")}`, location: "storage.buckets", explanation: "Files in a public bucket are downloadable by anyone with the URL.", evidence: "storage.buckets.public = true", impact: "Only an issue if private files are uploaded there.", recommendation: "Confirm only public assets (icons, APKs) go in these buckets.", retest: retestDb });
  }
}

// ---------------------------------------------------------------- npm audit
{
  const dir = join(REPORTS, "dependencies");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
  tools.dependencies = { ran: files.length > 0, projects: {} };
  for (const f of files) {
    const d = readJson(join(dir, f));
    tools.dependencies.projects[d.project] = d.metadata?.vulnerabilities ?? {};
    for (const [name, v] of Object.entries(d.vulnerabilities ?? {})) {
      const advisories = v.via.filter((x) => typeof x === "object");
      if (!advisories.length) continue; // only transitive "via" another package; reported there
      const fix = v.fixAvailable === true ? "npm audit fix" : v.fixAvailable ? `upgrade ${v.fixAvailable.name} to ${v.fixAvailable.version}${v.fixAvailable.isSemVerMajor ? " (major version)" : ""}` : "no fix published yet";
      add({
        tool: "npm-audit", rule: name, category: "dependency",
        severity: ["critical", "high", "moderate", "low"].includes(v.severity) ? (v.severity === "moderate" ? "medium" : v.severity) : "low",
        title: `Vulnerable dependency: ${name} (${d.project})`,
        location: `${d.project === "admin" ? "admin/" : ""}package-lock.json → ${name} ${v.range}`,
        explanation: advisories.map((a) => `• ${a.title}`).join("\n"),
        evidence: advisories.map((a) => `${a.url} (affects ${a.range})`).join("\n"),
        impact: "Depends on whether the vulnerable feature is used; see each advisory. The installed version is within the affected range.",
        recommendation: `Fix: ${fix}. Then run npm run build and the Playwright audit before deploying.`,
        retest: "npm run audit:deps",
      });
    }
  }
}

// ---------------------------------------------------------------- triage + dedupe
const triage = readJson(join(CONFIG, "triage.json"))?.rules ?? [];
for (const f of findings) {
  for (const t of triage) {
    if (t.tool !== f.tool) continue;
    if (!new RegExp(`^(${t.rule})$`).test(String(f.rule))) continue;
    if (t.path && !new RegExp(t.path).test(f.location)) continue;
    if (t.status) f.status = t.status;
    if (t.severity) f.severity = t.severity;
    if (t.note) f.triage = t.note;
    break;
  }
}
const seen = new Set();
const unique = [];
for (const f of findings) {
  const key = `${f.category}|${f.title}|${f.location}`.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);
  unique.push(f);
}
const active = unique.filter((f) => ["confirmed", "potential"].includes(f.status));
const suppressed = unique.filter((f) => !["confirmed", "potential"].includes(f.status));
active.sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || (a.status === "confirmed" ? -1 : 1) - (b.status === "confirmed" ? -1 : 1) || a.category.localeCompare(b.category));
active.forEach((f, i) => (f.id = `F-${String(i + 1).padStart(3, "0")}`));

const count = (pred) => active.filter(pred).length;
const bySev = Object.fromEntries(SEV.map((s) => [s, count((f) => f.severity === s)]));
const cats = ["security", "secrets", "dependency", "database", "functional", "performance", "accessibility", "seo"];
const byCat = Object.fromEntries(cats.map((c) => [c, count((f) => f.category === c)]));

const generatedAt = new Date().toISOString();
const gitSha = (() => {
  try { return execSync("git rev-parse --short HEAD", { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; }
})();

writeJson(join(REPORTS, "audit-report.json"), { generatedAt, tools, totals: { total: active.length, bySeverity: bySev, byCategory: byCat, confirmed: count((f) => f.status === "confirmed"), potential: count((f) => f.status === "potential"), suppressed: suppressed.length }, findings: active, suppressed });

// ---------------------------------------------------------------- Markdown
const md = [];
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
md.push(`# Flixvault audit report`, "", `Generated ${generatedAt.replace("T", " ").slice(0, 16)} UTC${gitSha ? ` · commit ${gitSha}` : ""}. Secret values are never shown.`, "");
md.push(`## Summary`, "", `| Total | Critical | High | Medium | Low | Info | Confirmed | Potential |`, `|---|---|---|---|---|---|---|---|`,
  `| **${active.length}** | ${bySev.critical} | ${bySev.high} | ${bySev.medium} | ${bySev.low} | ${bySev.info} | ${count((f) => f.status === "confirmed")} | ${count((f) => f.status === "potential")} |`, "");
md.push(`| Area | Findings |`, `|---|---|`, ...cats.map((c) => `| ${c[0].toUpperCase() + c.slice(1)} | ${byCat[c]} |`), "");
md.push("**Confirmed** = verified by the tool or by review (vulnerable version installed, header absent, file present). **Potential** = a risk pattern that needs a human decision; it may be intended.", "");
md.push(`## Tools run`, "", `| Tool | Result |`, `|---|---|`);
const t = tools;
md.push(`| Playwright (functional) | ${t.playwright.ran ? `${t.playwright.passed} passed, ${t.playwright.failed} failed, ${t.playwright.flaky} flaky, ${t.playwright.skipped} skipped · audit/reports/playwright/html/index.html` : "not run"} |`);
md.push(`| Lighthouse | ${t.lighthouse.ran ? t.lighthouse.pages.map((p) => `${p.path} ${p.formFactor}: P${p.scores.performance} A${p.scores.accessibility} BP${p.scores["best-practices"]} SEO${p.scores.seo}`).join("<br>") : "not run"} |`);
md.push(`| Semgrep | ${t.semgrep.ran ? `${t.semgrep.results} raw results, ${t.semgrep.parseErrors} file(s) not parsed` : "not run"} |`);
md.push(`| Gitleaks | ${t.gitleaks.ran ? `${t.gitleaks.history} in Git history, ${t.gitleaks.worktree} in current files (redacted)` : "not run"} |`);
md.push(`| OWASP ZAP | ${t.zap.ran ? t.zap.modes.map((m) => `${m.mode} on ${m.target}: ${m.alerts} alert types`).join("<br>") : "not run"} |`);
md.push(`| Database | ${t.database.ran ? `${t.database.local ? `local: ${t.database.local.skipped ?? `${t.database.local.migrations} migrations applied, repo RLS tests ${t.database.local.repoTestsPassed ? "passed" : "FAILED"}`}` : "local: not run"}; advisors: ${t.database.advisors.length ? t.database.advisors.join(", ") : "not fetched"}` : "not run"} |`);
md.push(`| npm audit | ${t.dependencies.ran ? Object.entries(t.dependencies.projects).map(([k, v]) => `${k}: ${v.total ?? 0} (${v.critical ?? 0} critical, ${v.high ?? 0} high)`).join("<br>") : "not run"} |`, "");

md.push(`## Findings at a glance`, "", `| ID | Severity | Status | Area | Issue | Where |`, `|---|---|---|---|---|---|`);
for (const f of active) md.push(`| ${f.id} | ${f.severity} | ${f.status} | ${f.category} | ${esc(f.title)} | ${esc(f.location.slice(0, 90))}${f.location.length > 90 ? "…" : ""} |`);
md.push("");
for (const sev of SEV) {
  const list = active.filter((f) => f.severity === sev);
  if (!list.length) continue;
  md.push(`## ${sev[0].toUpperCase() + sev.slice(1)} (${list.length})`, "");
  for (const f of list) {
    md.push(`### ${f.id} · ${f.title}`, "",
      `- **Severity:** ${f.severity} · **Status:** ${f.status} · **Area:** ${f.category} · **Tool:** ${f.tool}`,
      `- **Affected:** ${f.location}`,
      `- **Explanation:** ${f.explanation.replace(/\n/g, " ")}`,
      `- **Evidence:** ${f.evidence.replace(/\n/g, "; ")}`,
      `- **Potential impact:** ${f.impact}`,
      `- **Recommended solution:** ${f.recommendation}`,
      ...(f.triage ? [`- **Reviewer note:** ${f.triage}`] : []),
      `- **Retest:** \`${f.retest}\``, "");
  }
}
if (suppressed.length) {
  md.push(`## Appendix: false positives, duplicates and accepted risks (${suppressed.length})`, "", "Matched a decision in audit/config/triage.json, so they are not counted above.", "", `| Status | Tool | Issue | Where | Note |`, `|---|---|---|---|---|`);
  for (const f of suppressed) md.push(`| ${f.status} | ${f.tool} | ${esc(f.title)} | ${esc(f.location.slice(0, 80))} | ${esc(f.triage)} |`);
  md.push("");
}
writeFileSync(join(REPORTS, "audit-report.md"), md.join("\n"));

// ---------------------------------------------------------------- HTML
const h = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const color = { critical: "#9f1239", high: "#c2410c", medium: "#a16207", low: "#1d4ed8", info: "#475569" };
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flixvault audit report</title><style>
body{font:15px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;color:#0f172a;max-width:1100px;margin:0 auto;padding:24px;background:#f8fafc}
h1{margin:0 0 4px}h2{margin-top:36px;border-bottom:1px solid #e2e8f0;padding-bottom:6px}.muted{color:#64748b}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:16px 0}.tile{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px}
.tile b{display:block;font-size:26px}table{border-collapse:collapse;width:100%;background:#fff;font-size:14px}td,th{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}
.sev{display:inline-block;color:#fff;border-radius:999px;padding:1px 9px;font-size:12px;font-weight:600;text-transform:uppercase}
details{background:#fff;border:1px solid #e2e8f0;border-radius:10px;margin:8px 0;padding:10px 14px}summary{cursor:pointer;font-weight:600}
dl{display:grid;grid-template-columns:170px 1fr;gap:4px 12px;margin:12px 0 4px}dt{color:#64748b}dd{margin:0;white-space:pre-wrap;word-break:break-word}code{background:#f1f5f9;padding:1px 5px;border-radius:4px}
</style></head><body>
<h1>Flixvault audit report</h1><p class="muted">Generated ${h(generatedAt)} · secret values are never shown · machine-readable: audit-report.json</p>
<div class="tiles"><div class="tile"><b>${active.length}</b>Total</div>${SEV.map((s) => `<div class="tile"><b style="color:${color[s]}">${bySev[s]}</b>${s}</div>`).join("")}
<div class="tile"><b>${count((f) => f.status === "confirmed")}</b>confirmed</div><div class="tile"><b>${count((f) => f.status === "potential")}</b>potential</div></div>
<table><tr>${cats.map((c) => `<th>${c}</th>`).join("")}</tr><tr>${cats.map((c) => `<td>${byCat[c]}</td>`).join("")}</tr></table>
<h2>Findings</h2>
${active.map((f) => `<details${["critical", "high"].includes(f.severity) ? " open" : ""}><summary><span class="sev" style="background:${color[f.severity]}">${f.severity}</span> ${h(f.id)} · ${h(f.title)} <span class="muted">(${h(f.status)}, ${h(f.category)})</span></summary>
<dl><dt>Affected</dt><dd>${h(f.location)}</dd><dt>Explanation</dt><dd>${h(f.explanation)}</dd><dt>Evidence</dt><dd>${h(f.evidence)}</dd><dt>Potential impact</dt><dd>${h(f.impact)}</dd><dt>Recommended solution</dt><dd>${h(f.recommendation)}</dd>${f.triage ? `<dt>Reviewer note</dt><dd>${h(f.triage)}</dd>` : ""}<dt>Retest</dt><dd><code>${h(f.retest)}</code></dd><dt>Tool</dt><dd>${h(f.tool)} · ${h(f.rule)}</dd></dl></details>`).join("\n")}
${suppressed.length ? `<h2>False positives, duplicates and accepted risks (${suppressed.length})</h2><table><tr><th>Status</th><th>Tool</th><th>Issue</th><th>Where</th><th>Note</th></tr>${suppressed.map((f) => `<tr><td>${h(f.status)}</td><td>${h(f.tool)}</td><td>${h(f.title)}</td><td>${h(f.location)}</td><td>${h(f.triage)}</td></tr>`).join("")}</table>` : ""}
</body></html>`;
writeFileSync(join(REPORTS, "audit-report.html"), html);

log(`report: ${active.length} findings (critical ${bySev.critical}, high ${bySev.high}, medium ${bySev.medium}, low ${bySev.low}, info ${bySev.info}), ${suppressed.length} suppressed`);
log(`→ audit/reports/audit-report.html | .md | .json`);
