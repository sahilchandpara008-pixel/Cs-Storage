// Database audit (read-only):
//  1. Local: applies supabase/migrations to a throwaway Postgres and inspects the
//     catalog (RLS, policies, grants, SECURITY DEFINER, indexes). See run-db-local.sh.
//  2. Live: Supabase Security Advisor + Performance Advisor for the real project,
//     through the Management API, when SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF
//     are set (a personal access token; never the service-role key). Read-only GETs.
// Nothing is changed in any database. Output: audit/reports/database/
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { AUDIT_DIR, REPORTS, ensureDir, log, writeJson } from "./lib/common.mjs";

const out = ensureDir(REPORTS, "database");
const r = spawnSync("bash", [join(AUDIT_DIR, "scripts", "run-db-local.sh")], { stdio: "inherit" });
if (r.status !== 0) log("db local checks failed to run");

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
if (token && ref) {
  for (const kind of ["security", "performance"]) {
    try {
      const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/advisors/${kind}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      writeJson(join(out, `advisors-${kind}.json`), { source: "supabase-management-api", fetchedAt: new Date().toISOString(), ...body });
      log(`supabase ${kind} advisor: ${(body.lints ?? []).length} lints`);
    } catch (e) {
      log(`supabase ${kind} advisor unavailable: ${e.message}`);
    }
  }
} else {
  log("live advisors skipped (set SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF, or save advisor JSON as audit/reports/database/advisors-{security,performance}.json)");
}
