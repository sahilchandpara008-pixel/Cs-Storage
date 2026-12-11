#!/usr/bin/env bash
# Applies supabase/migrations to a throwaway local Postgres (nothing remote is
# touched) and runs the catalog checks, then deletes it. Also runs the repo's own
# DB tests (supabase/tests/run_tests.sh) unchanged.
# Output: audit/reports/database/local.json   Needs initdb/pg_ctl/psql (Postgres 15+).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
out="$root/audit/reports/database"
mkdir -p "$out"

if ! command -v pg_ctl >/dev/null; then
  pgbin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
  [ -n "$pgbin" ] && PATH="$pgbin:$PATH"
fi
command -v pg_ctl >/dev/null || { echo '{"skipped":"Postgres (initdb/pg_ctl/psql) not installed"}' > "$out/local.json"; echo "[audit] db: Postgres not installed, local checks skipped"; exit 0; }

# Postgres refuses to run as root.
asuser=()
if [ "$(id -u)" = 0 ]; then asuser=(runuser -u postgres --); fi

data="$(mktemp -d)"; chmod 777 "$data"
port=55433
cleanup() { "${asuser[@]}" pg_ctl -D "$data/pg" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$data"; }
trap cleanup EXIT
"${asuser[@]}" initdb -D "$data/pg" -U postgres --auth=trust >/dev/null
"${asuser[@]}" pg_ctl -D "$data/pg" -o "-p $port -k $data -c listen_addresses=''" -l "$data/log" -w start >/dev/null
psqlr() { "${asuser[@]}" psql -h "$data" -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -t -A "$@"; }

psqlr -f "$root/supabase/tests/supabase_stub.sql" >/dev/null 2>&1
applied=0; failed=""
for f in "$root"/supabase/migrations/*.sql; do
  if psqlr -f "$f" >/dev/null 2>"$data/err"; then applied=$((applied + 1))
  else failed="$(basename "$f"): $(grep -m1 ERROR "$data/err" | cut -c1-200)"; break; fi
done

if [ -z "$failed" ]; then
  psqlr -f "$root/audit/database/catalog-checks.sql" > "$data/catalog.json"
else
  echo '{}' > "$data/catalog.json"
fi

# The repository's own schema + RLS behaviour tests, run exactly as CI runs them.
tests_ok=true; tests_out=""
if ! r="$(bash "$root/supabase/tests/run_tests.sh" 2>&1)"; then
  tests_ok=false; tests_out="$(grep -m3 -E 'ERROR|FAIL' <<<"$r" | cut -c1-300 | tr '\n' ' ')"
fi
python3 - "$data/catalog.json" "$out/local.json" "$applied" "$failed" "$tests_ok" "$tests_out" <<'PY'
import json, sys
cat, out, applied, failed, ok, tests = sys.argv[1:]
d = json.load(open(cat))
d.update(migrations_applied=int(applied), migration_error=failed or None,
         repo_db_tests_passed=(ok == "true"), repo_db_test_errors=tests or None)
json.dump(d, open(out, "w"), indent=2)
print(f"[audit] db local: {applied} migrations applied, repo tests {'passed' if ok == 'true' else 'FAILED'}, "
      f"{len(d.get('tables_without_rls', []))} tables without RLS, {len(d.get('secdef_without_search_path', []))} SECURITY DEFINER fns without search_path")
PY
