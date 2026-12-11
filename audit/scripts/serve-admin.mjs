// Builds and starts the admin panel locally for auditing (http://127.0.0.1:3100).
// Uses the developer's admin/.env.local if it exists; otherwise placeholder
// Supabase settings that point at a closed local port, so nothing reaches a
// real backend. Nothing is written to any env file.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, LOCAL_PORT, LOCAL_URL, isUp, log } from "./lib/common.mjs";

const admin = join(ROOT, "admin");

export function adminEnv() {
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
  if (!existsSync(join(admin, ".env.local")) && !env.NEXT_PUBLIC_SUPABASE_URL) {
    env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54399";
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_audit_placeholder";
  }
  return env;
}

function run(cmd, args, opts) {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status})`);
}

export async function startAdmin({ rebuild = process.env.AUDIT_SKIP_BUILD !== "1" } = {}) {
  if (await isUp(LOCAL_URL)) {
    log(`admin already running at ${LOCAL_URL}`);
    return { url: LOCAL_URL, stop: () => {} };
  }
  const env = adminEnv();
  if (!existsSync(join(admin, "node_modules"))) run("npm", ["ci", "--no-audit", "--no-fund"], { cwd: admin, env });
  if (rebuild || !existsSync(join(admin, ".next", "BUILD_ID"))) {
    log("building admin (next build)…");
    run("npm", ["run", "build"], { cwd: admin, env });
  }
  log(`starting admin at ${LOCAL_URL}`);
  // Run next directly (no npx/npm wrapper) in our own process group, so stopping
  // this script, or Playwright stopping its web server, also stops the server.
  const child = spawn(process.execPath, [join(admin, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(LOCAL_PORT)], {
    cwd: admin,
    env,
    stdio: "ignore",
  });
  process.on("exit", () => child.kill("SIGTERM"));
  for (let i = 0; i < 60; i++) {
    if (await isUp(LOCAL_URL)) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!(await isUp(LOCAL_URL))) throw new Error("admin did not start");
  return {
    url: LOCAL_URL,
    stop: () => {
      child.kill("SIGTERM");
    },
  };
}

// `npm run audit:serve`: build, start and keep running until Ctrl+C.
if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await startAdmin();
  log(`ready: ${s.url}  (Ctrl+C to stop)`);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { s.stop(); process.exit(0); });
  setInterval(() => {}, 1 << 30);
}
