#!/usr/bin/env bash
# Gitleaks secret detection: the whole Git history plus the current files
# (including untracked ones such as a stray .env). Values are always redacted.
# Writes audit/reports/gitleaks/{history,worktree}.json (+ .sarif).
# Env: GITLEAKS_LOG_OPTS="origin/main..HEAD" → scan only those commits (used on PRs).
#      GITLEAKS_FAIL=1 → exit 1 when anything is found (CI gate).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
out="$root/audit/reports/gitleaks"
cfg="$root/audit/config/gitleaks.toml"
version="8.30.1"
mkdir -p "$out"
rm -f "$out"/history.* "$out"/worktree.*   # results of a previous run
cd "$root"

gl="$(command -v gitleaks || true)"
if [ -z "$gl" ]; then
  tools="$root/audit/.tools"; gl="$tools/gitleaks"
  if [ ! -x "$gl" ]; then
    os="$(uname -s | tr '[:upper:]' '[:lower:]')"; arch="$(uname -m)"
    case "$arch" in x86_64|amd64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; esac
    [ "$os" = darwin ] || os=linux
    file="gitleaks_${version}_${os}_${arch}.tar.gz"
    base="https://github.com/gitleaks/gitleaks/releases/download/v${version}"
    tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
    echo "[audit] downloading gitleaks v$version ($os/$arch)"
    curl -sSfL -o "$tmp/$file" "$base/$file"
    curl -sSfL -o "$tmp/sums" "$base/gitleaks_${version}_checksums.txt"
    (cd "$tmp" && grep " $file\$" sums | sha256sum -c --quiet -) || { echo "[audit] gitleaks checksum mismatch" >&2; exit 1; }
    mkdir -p "$tools"; tar -xzf "$tmp/$file" -C "$tools" gitleaks
  fi
fi

common=(--config "$cfg" --redact=100 --no-banner --exit-code 0 --log-level warn)
found=0

if git rev-parse --git-dir >/dev/null 2>&1; then
  [ "$(git rev-parse --is-shallow-repository)" = true ] && echo "[audit] note: shallow clone, only fetched history is scanned (git fetch --unshallow for all)"
  log_opts=(); [ -n "${GITLEAKS_LOG_OPTS:-}" ] && log_opts=(--log-opts "$GITLEAKS_LOG_OPTS")
  "$gl" git "${common[@]}" "${log_opts[@]}" --report-format json --report-path "$out/history.json" .
  "$gl" git "${common[@]}" "${log_opts[@]}" --report-format sarif --report-path "$out/history.sarif" . >/dev/null
fi
if [ -z "${GITLEAKS_LOG_OPTS:-}" ]; then
  "$gl" dir "${common[@]}" --report-format json --report-path "$out/worktree.json" .
fi

# Belt and braces: make sure no report holds an unredacted value.
python3 - "$out" <<'PY'
import json, os, sys
out = sys.argv[1]; total = 0
for name in ("history.json", "worktree.json"):
    p = os.path.join(out, name)
    if not os.path.exists(p): continue
    data = json.load(open(p)) or []
    for f in data:
        f["Secret"] = "REDACTED"; f["Match"] = "REDACTED"
    json.dump(data, open(p, "w"), indent=2)
    print(f"[audit] gitleaks {name}: {len(data)} findings ({len({(f['RuleID'], f['File']) for f in data})} unique rule/file)")
    total += len(data)
open(os.path.join(out, ".count"), "w").write(str(total))
PY
found="$(cat "$out/.count")"; rm -f "$out/.count"
if [ "${GITLEAKS_FAIL:-0}" = 1 ] && [ "$found" -gt 0 ]; then
  echo "[audit] gitleaks: $found secret(s) found → failing" >&2; exit 1
fi
