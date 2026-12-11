# Flixvault audit toolkit

One place to run functional, performance, security, secrets, dynamic (DAST),
database and dependency audits of this repository, and get one consolidated
report.

Nothing here changes the app, its database, its environment variables or its
deployments. All audits are read-only. By default the website audits run against
a **local build** of `admin/` with placeholder Supabase settings, so they never
reach the real backend.

## What was found in the project (inspection, Dec 2026)

| Part | What it is |
|---|---|
| `admin/` | Next.js 15.5 (App Router, React 19, Tailwind 4, TypeScript), npm. Admin panel + public pages (`/home`, `/d`, `/privacy`, `/terms`, `/delete-account`, `/report-content`). Hosted on Vercel (`flixvault-app.vercel.app`). |
| `supabase/` | Supabase Postgres: 56 migrations with RLS policies, 16 Deno Edge Functions, plain-Postgres RLS tests (`supabase/tests/run_tests.sh`). |
| `mobile/` | Flutter Android app (Dart), built by GitHub Actions. |
| Auth | Supabase Auth. Admin panel: email + password, then a row in `public.admins` (`requireAdmin()` / `requireOwner()` in `admin/lib/auth.ts`, middleware redirects signed-out visitors). App: Supabase Auth incl. anonymous sign-ins. No public admin registration. |
| CI/CD | GitHub Actions: `admin.yml` (lint + build), `db-tests.yml`, `mobile.yml` (APKs), `supabase-deploy.yml` (manual). Admin deploys via Vercel. |
| Existing tests | Flutter unit tests, SQL RLS tests. No browser tests, no audit tools before this toolkit. |

## Tools

| Tool | Checks | Where it runs |
|---|---|---|
| **Playwright** | Public pages, links and buttons, navigation, login, signed-out access control, form validation, admin dashboard pages, visitor + admin journeys; desktop / tablet / mobile; Chromium, Firefox, WebKit. Screenshots, video and trace on failure; HTML report. | `audit/playwright/tests`, config `audit/config/playwright.config.ts` |
| **Lighthouse** | Performance, accessibility, SEO, best practices, Core Web Vitals (LCP, CLS, TBT), JS/CSS/image optimisation. HTML + JSON per page. | `audit/scripts/run-lighthouse.mjs`, config `audit/config/lighthouse.config.mjs` |
| **Semgrep** | Security patterns: injection, XSS, insecure APIs, hard-coded credentials, GitHub Actions, Kotlin, plus project rules (Supabase secret key in browser code, admin server actions without `requireAdmin`, service-role use in Edge Functions, open redirects…). | `audit/scripts/run-semgrep.sh`, rules `audit/config/semgrep/` |
| **Gitleaks** | API keys, tokens, private keys, keystores, Supabase secret / service-role keys, Gradle signing passwords, in the whole Git history and the current files. **Values are always redacted.** | `audit/scripts/run-gitleaks.sh`, config `audit/config/gitleaks.toml` |
| **OWASP ZAP** (Docker) | Security headers, cookie flags, information leaks, common OWASP Top 10 issues. Passive by default; active only with explicit approval. | `audit/scripts/run-zap.sh`, rules `audit/config/zap-baseline.conf` |
| **Database** | Migrations replayed on a throwaway Postgres: RLS on every public table, policies that allow every row, SECURITY DEFINER functions without `search_path`, views bypassing RLS, unindexed foreign keys, missing primary keys, public buckets; the repo's own RLS tests; **Supabase Security Advisor + Performance Advisor** of the live project (read-only). | `audit/scripts/run-db-audit.mjs`, `audit/database/catalog-checks.sql` |
| **npm audit** | Known vulnerabilities in `admin/` production dependencies (and the audit tooling). Never runs `npm audit fix`. | `audit/scripts/run-npm-audit.mjs` |

## Commands

Run from the repository root (`npm ci` once first).

| Command | Does |
|---|---|
| `npm run audit:all` | Builds and starts the admin locally once, runs every audit below, writes the consolidated report. |
| `npm run audit:tests` | Playwright (Chromium; desktop, tablet, mobile). `npm run audit:tests:all-browsers` adds Firefox + WebKit. |
| `npm run audit:performance` | Lighthouse on the pages in `audit/config/targets.json`. `AUDIT_LH_DESKTOP=1` adds a desktop pass. |
| `npm run audit:security` | Semgrep + Gitleaks + npm audit (`audit:semgrep`, `audit:gitleaks`, `audit:deps` individually). |
| `npm run audit:zap` | ZAP baseline (passive) scan. |
| `npm run audit:zap:active` | ZAP full active scan — see the safety rules below. |
| `npm run audit:db` | Database checks + Supabase advisors. |
| `npm run audit:report` | Rebuilds the consolidated report from whatever results exist. |
| `npm run audit:serve` | Builds and starts the admin at http://127.0.0.1:3100 and leaves it running. |

Reports land in `audit/reports/` (not committed):

- `audit-report.html` / `.md` / `.json` — the consolidated report
- `playwright/html/index.html` — Playwright report; failure screenshots, videos and traces in `audit/screenshots/playwright/`
- `lighthouse/*.html` — one Lighthouse report per page
- `semgrep/`, `gitleaks/`, `zap/`, `database/`, `dependencies/` — raw tool output (SARIF/JSON/HTML)

A sample consolidated report from the first run is in
[sample-audit-report.md](sample-audit-report.md).

## First-time setup

| Need | Install |
|---|---|
| Node.js 22+ | already used by `admin/` |
| Playwright browsers | `npx playwright install --with-deps chromium firefox webkit` |
| Semgrep | `pipx install semgrep` (or `pip install semgrep`) |
| Gitleaks | nothing: the script downloads a pinned release (v8.30.1, checksum-verified) into `audit/.tools/` if `gitleaks` is not on `PATH` |
| Docker | for ZAP (`zaproxy/zap-stable` image is pulled on first use) |
| Postgres 15+ client/server tools | for the local database checks (`initdb`, `pg_ctl`, `psql`); skipped with a note if missing |

## Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `AUDIT_BASE_URL` | local build on `http://127.0.0.1:3100` | Audit another deployment, e.g. a Vercel preview or staging URL. |
| `AUDIT_PORT` | `3100` | Port for the local build. |
| `AUDIT_ADMIN_EMAIL`, `AUDIT_ADMIN_PASSWORD` | unset → admin tests skipped | A **dedicated test admin on staging**, used for the read-only dashboard tests and the admin journey. Never use the production owner account. |
| `AUDIT_BROWSERS` | `chromium` | `chromium,firefox,webkit` |
| `AUDIT_VIDEO` | on (failures only) | `off` where Playwright's ffmpeg is not installed. |
| `AUDIT_CHROMIUM_PATH` / `CHROME_PATH` | Playwright's Chromium | Use another Chromium/Chrome binary. |
| `AUDIT_SKIP` | — | Skip steps in `audit:all`, e.g. `zap,db`. |
| `AUDIT_SKIP_BUILD` | — | `1` reuses the existing `admin/.next` build. |
| `SEMGREP_OFFLINE` | auto | `1` forces the community rules from GitHub instead of the Semgrep registry. |
| `SEMGREP_BASELINE_REF` | — | Report only findings new since this Git ref. |
| `GITLEAKS_LOG_OPTS`, `GITLEAKS_FAIL` | — | Commit range to scan; `1` = exit 1 on any finding. |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` | unset → advisors skipped | Supabase **personal access token** (Account → Access Tokens) and project ref, for the live Security/Performance Advisors. Read-only calls. **Never** use the service-role key or the database password. |
| `AUDIT_ZAP_ACTIVE_APPROVED`, `AUDIT_STAGING_HOSTS`, `AUDIT_PRODUCTION_HOSTS` | — | Active-scan approval, allowed staging hosts, extra production hosts. |

The local build reads `admin/.env.local` if you have one; otherwise it uses
placeholder Supabase settings that point at a closed port. No env file is
written or changed.

## Safety rules built into the scripts

- **Playwright never submits a complete public form** (no support requests are created) and the dashboard tests only open pages and menus — nothing is saved, deleted, approved or sent. The login test uses `audit-no-such-user@example.invalid`.
- **ZAP baseline** only spiders with normal GET requests and passive checks.
- **ZAP active** (`audit:zap:active`) is refused unless **all** of these hold:
  `AUDIT_ZAP_ACTIVE_APPROVED=yes`; the target is not a production host
  (`flixvault-app.vercel.app` and anything in `AUDIT_PRODUCTION_HOSTS`, always refused); and the
  target is the local build or a host listed in `AUDIT_STAGING_HOSTS`.
  Against a staging deployment backed by a real Supabase project, an active scan
  will submit forms with attack strings: use a staging Supabase project you can
  reset, and get approval first. Example:

  ```bash
  AUDIT_BASE_URL=https://staging.example.com AUDIT_STAGING_HOSTS=staging.example.com AUDIT_ZAP_ACTIVE_APPROVED=yes npm run audit:zap:active
  ```
- **Database**: the local checks use a throwaway Postgres that is deleted afterwards; the advisors are read-only API calls. No policy, schema or data is ever changed — fixes go in new migrations, written by a person.
- **Secrets** are redacted by Gitleaks (`--redact=100`) and again by the script before the report is written; Semgrep secret findings show only the location.

## How the consolidated report works

`audit/scripts/consolidate-report.mjs` reads each tool's output and turns it
into findings with: title, severity (critical / high / medium / low / info),
status (**confirmed** or **potential**), affected file / URL / component,
explanation, evidence, impact, recommended fix and a retest command.

- The same problem reported by several pages or tools is merged into one finding.
- `audit/config/triage.json` records reviewed decisions (false positive,
  duplicate, accepted risk, or a corrected severity) with a reason. Those
  findings move to an appendix so the next report does not raise them again.
  **Add an entry whenever you review a finding.**

## CI (GitHub Actions)

`.github/workflows/audit.yml` runs on every pull request, weekly (Monday 03:17
UTC) and on demand (Actions → Audit → Run workflow). The existing workflows are
unchanged.

| Job | Blocks a PR? | What |
|---|---|---|
| `secrets` | yes | Gitleaks on the PR's commits only (weekly: whole history, report only). |
| `sast` | yes | Semgrep; fails on **new** high-severity findings (`--baseline-commit`); SARIF goes to the Security tab. |
| `functional` | yes | Playwright on Chromium, Firefox and WebKit at desktop/tablet/mobile sizes, against a local build. |
| `quality` | no | npm audit (warning annotation on critical/high), database checks, Lighthouse, ZAP baseline against the local build. |
| `report` | — | Consolidated report as the `audit-report` artifact + a summary on the run page. |

**To stop a failing check from being merged (and so deployed):** Settings →
Branches → branch protection (or a ruleset) for `claude/pensive-allen-07t7y7` (the default branch) →
*Require status checks to pass* → add `Audit / secrets`, `Audit / sast`,
`Audit / functional`. Vercel deploys whatever lands on the production branch,
so blocking the merge is what keeps it from deploying. Optional repository
secrets `AUDIT_SUPABASE_ACCESS_TOKEN` and `AUDIT_SUPABASE_PROJECT_REF` enable the
live Supabase advisors in CI.

## What is not covered (and what to use instead)

- **The Flutter Android app** (`mobile/`): Playwright and Lighthouse test web
  pages only. For the app use Flutter's `integration_test` (or Patrol) on an
  emulator in CI, and Firebase Test Lab / Play pre-launch reports for devices.
  Kotlin and config files in `mobile/` are still covered by Semgrep and Gitleaks.
  Semgrep has no Dart support.
- **Edge Functions at runtime** (Deno): covered statically (Semgrep), not
  dynamically. Test them on a staging Supabase project with `supabase functions serve`.
- **Signed-in admin pages** in CI: they need a test admin on a staging Supabase project; set
  `AUDIT_ADMIN_EMAIL` / `AUDIT_ADMIN_PASSWORD` and `AUDIT_BASE_URL` (staging) to include them.
