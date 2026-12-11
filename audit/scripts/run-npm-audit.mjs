// Dependency vulnerability check (npm audit) for admin/ and the audit tooling.
// Read-only: never runs `npm audit fix`. Output: audit/reports/dependencies/<name>.json
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { REPORTS, ROOT, ensureDir, log, writeJson } from "./lib/common.mjs";

const out = ensureDir(REPORTS, "dependencies");
for (const [name, dir] of [["admin", join(ROOT, "admin")], ["audit-tooling", ROOT]]) {
  if (!existsSync(join(dir, "package-lock.json"))) continue;
  const r = spawnSync("npm", ["audit", "--json", ...(name === "admin" ? ["--omit=dev"] : [])], { cwd: dir, encoding: "utf8" });
  let data;
  try { data = JSON.parse(r.stdout); } catch { log(`npm audit ${name}: could not run (${r.stderr?.slice(0, 200)})`); continue; }
  writeJson(join(out, `${name}.json`), { project: name, productionOnly: name === "admin", ...data });
  log(`npm audit ${name}: ${JSON.stringify(data.metadata?.vulnerabilities ?? {})}`);
}
