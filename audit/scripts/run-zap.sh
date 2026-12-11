#!/usr/bin/env bash
# OWASP ZAP dynamic scan in Docker.
#   baseline (default): spider + PASSIVE checks only (headers, cookies, info leaks).
#                       Sends only normal GET requests. Safe for any environment you own.
#   active:             spider + ACTIVE attacks (injection, XSS…). Refused unless
#                       AUDIT_ZAP_ACTIVE_APPROVED=yes AND the target is the local build
#                       or a host listed in AUDIT_STAGING_HOSTS. Never production.
# Target: AUDIT_BASE_URL, or the local admin build (started if needed).
# Reports: audit/reports/zap/zap-<mode>.{html,json,md}
set -euo pipefail
mode="${1:-baseline}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
out="$root/audit/reports/zap"
image="${ZAP_IMAGE:-zaproxy/zap-stable}"
cd "$root"
mkdir -p "$out"; chmod 777 "$out"

command -v docker >/dev/null || { echo "[audit] docker is required for ZAP (or install ZAP and run zap-baseline.py yourself)" >&2; exit 127; }
docker info >/dev/null 2>&1 || { echo "[audit] the Docker daemon is not running" >&2; exit 127; }

port="${AUDIT_PORT:-3100}"
target="${AUDIT_BASE_URL:-http://127.0.0.1:$port}"
target="${target%/}"
host="$(node -e 'console.log(new URL(process.argv[1]).hostname)' "$target")"
is_prod="$(node --input-type=module -e "import {isProduction} from '$root/audit/scripts/lib/common.mjs'; console.log(isProduction(process.argv[1]))" "$target")"

if [ "$mode" = active ]; then
  if [ "$is_prod" = true ]; then echo "[audit] REFUSED: $host is production. Active scans only run against local or staging." >&2; exit 2; fi
  if [ "${AUDIT_ZAP_ACTIVE_APPROVED:-}" != yes ]; then
    echo "[audit] REFUSED: active scanning sends attack payloads. Set AUDIT_ZAP_ACTIVE_APPROVED=yes to confirm $target is an authorised test environment." >&2; exit 2
  fi
  case "$host" in
    127.0.0.1|localhost) ;;
    *) if ! tr ',' '\n' <<<"${AUDIT_STAGING_HOSTS:-}" | grep -qx "$host"; then
         echo "[audit] REFUSED: $host is not in AUDIT_STAGING_HOSTS." >&2; exit 2; fi ;;
  esac
  script=zap-full-scan.py
elif [ "$mode" = baseline ]; then
  script=zap-baseline.py
else
  echo "usage: run-zap.sh [baseline|active]" >&2; exit 64
fi

# Start the local build when auditing it.
server_pid=""
if [ -z "${AUDIT_BASE_URL:-}" ] && ! curl -s -o /dev/null -m 5 "$target/login"; then
  node audit/scripts/serve-admin.mjs >/dev/null 2>&1 & server_pid=$!
  for _ in $(seq 1 300); do curl -s -o /dev/null -m 2 "$target/login" && break; sleep 1; done
fi
trap '[ -n "$server_pid" ] && kill "$server_pid" 2>/dev/null || true' EXIT

net=()
case "$host" in
  127.0.0.1|localhost)
    if [ "$(uname -s)" = Linux ]; then net=(--network host)
    else target="${target/$host/host.docker.internal}"; fi ;;
esac

cp audit/config/zap-baseline.conf "$out/rules.conf"
echo "[audit] ZAP $mode scan of $target"
set +e
docker run --rm "${net[@]}" -v "$out:/zap/wrk:rw" -t "$image" "$script" \
  -t "$target" -c rules.conf -m 3 -T 15 -I -j \
  -r "zap-$mode.html" -J "zap-$mode.json" -w "zap-$mode.md" > "$out/zap-$mode.log" 2>&1
code=$?
set -e
rm -f "$out/rules.conf"
tail -n 5 "$out/zap-$mode.log"
# -I: warnings do not fail; exit 1 = a FAIL rule tripped; >2 = the scan broke.
if [ "$code" -gt 2 ]; then echo "[audit] ZAP failed (exit $code), see $out/zap-$mode.log" >&2; exit "$code"; fi
echo "[audit] ZAP $mode done → audit/reports/zap/zap-$mode.html"
exit 0
