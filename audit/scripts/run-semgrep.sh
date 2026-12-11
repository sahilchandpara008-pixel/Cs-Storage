#!/usr/bin/env bash
# Semgrep static analysis: registry rule packs + project rules in audit/config/semgrep.
# Writes audit/reports/semgrep/semgrep.json and semgrep.sarif. Never exits non-zero
# for findings (the CI workflow decides what blocks); exits non-zero if the scan fails.
# Env: SEMGREP_BASELINE_REF=origin/main → report only findings new since that ref.
#      SEMGREP_OFFLINE=1 → skip the registry and use community rules from GitHub.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
out="$root/audit/reports/semgrep"
mkdir -p "$out"
cd "$root"

if ! command -v semgrep >/dev/null; then
  echo "[audit] semgrep not found. Install: pipx install semgrep  (or: pip install semgrep)" >&2
  exit 127
fi

select_rules() {
configs=(--config audit/config/semgrep/flixvault.yml)
if [ "${SEMGREP_OFFLINE:-0}" != 1 ] && curl -sf -o /dev/null -m 10 https://semgrep.dev/c/p/default; then
  for pack in p/security-audit p/secrets p/owasp-top-ten p/javascript p/typescript p/react p/nextjs \
              p/nodejsscan p/xss p/sql-injection p/jwt p/github-actions p/kotlin; do
    configs+=(--config "$pack")
  done
  echo "[audit] semgrep: registry packs + project rules"
else
  # Registry unreachable: same community rules, straight from github.com/semgrep/semgrep-rules.
  cache="$root/audit/.cache/semgrep-rules"
  if [ ! -d "$cache/.git" ]; then
    git clone -q --depth 1 https://github.com/semgrep/semgrep-rules "$cache"
  fi
  # Keep only rule files (the repo also holds test fixtures and CI configs).
  rules="$root/audit/.cache/semgrep-community"
  rm -rf "$rules"; mkdir -p "$rules"
  # Security rules only (the registry packs above are security-focused too).
  for d in javascript typescript generic/secrets yaml/github-actions kotlin html; do
    [ -d "$cache/$d" ] || continue
    find "$cache/$d" -name '*.yaml' ! -name '*.test.yaml' ! -path '*/fixture*' \
      \( -path '*/security/*' -o -path '*/secrets/*' -o -path '*/github-actions/*' \) | while read -r f; do
      rel="${f#$cache/}"; mkdir -p "$rules/$(dirname "$rel")"; cp "$f" "$rules/$rel"
    done
  done
  configs+=(--config "$rules")
  echo "[audit] semgrep: registry unreachable → community rules from GitHub + project rules"
fi
}
select_rules

baseline=()
if [ -n "${SEMGREP_BASELINE_REF:-}" ]; then baseline=(--baseline-commit "$(git rev-parse "$SEMGREP_BASELINE_REF")"); fi

excludes=()
while read -r line; do
  [ -z "$line" ] || [ "${line:0:1}" = "#" ] && continue
  excludes+=(--exclude "${line%/}")
done < audit/config/semgrep/.semgrepignore

# Exit code 1 = findings (fine here); anything else = the scan itself failed.
scan() {
  semgrep scan "${configs[@]}" "${baseline[@]}" "${excludes[@]}" \
    --metrics=off --disable-version-check --timeout 30 --max-target-bytes 2000000 \
    --json-output="$out/semgrep.json" --sarif-output="$out/semgrep.sarif" --quiet > "$out/semgrep.txt"
}
set +e
scan; code=$?
if [ "$code" -gt 1 ] && [ "${SEMGREP_OFFLINE:-0}" != 1 ]; then
  echo "[audit] semgrep registry scan failed (exit $code); retrying with GitHub community rules"
  SEMGREP_OFFLINE=1; select_rules; scan; code=$?
fi
set -e
if [ "$code" -gt 1 ]; then echo "[audit] semgrep failed (exit $code)" >&2; exit "$code"; fi
python3 - "$out/semgrep.json" <<'PY'
import json, sys, collections
d = json.load(open(sys.argv[1]))
c = collections.Counter(r["extra"]["severity"] for r in d["results"])
print(f"[audit] semgrep: {len(d['results'])} findings {dict(c)}, {len(d.get('errors', []))} parse errors → audit/reports/semgrep/")
PY
