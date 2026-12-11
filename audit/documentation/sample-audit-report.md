# Flixvault audit report

Generated 2026-12-11 16:47 UTC · commit 7aa9905. Secret values are never shown.

## Summary

| Total | Critical | High | Medium | Low | Info | Confirmed | Potential |
|---|---|---|---|---|---|---|---|
| **41** | 3 | 1 | 12 | 22 | 3 | 30 | 11 |

| Area | Findings |
|---|---|
| Security | 8 |
| Secrets | 3 |
| Dependency | 2 |
| Database | 13 |
| Functional | 0 |
| Performance | 10 |
| Accessibility | 2 |
| Seo | 3 |

**Confirmed** = verified by the tool or by review (vulnerable version installed, header absent, file present). **Potential** = a risk pattern that needs a human decision; it may be intended.

## Tools run

| Tool | Result |
|---|---|
| Playwright (functional) | 126 passed, 0 failed, 0 flaky, 54 skipped · audit/reports/playwright/html/index.html |
| Lighthouse | /home mobile: P98 A94 BP100 SEO92<br>/d mobile: P99 A96 BP100 SEO82<br>/login mobile: P98 A96 BP100 SEO92<br>/privacy mobile: P99 A100 BP100 SEO91 |
| Semgrep | 41 raw results, 1 file(s) not parsed |
| Gitleaks | 4 in Git history, 5 in current files (redacted) |
| OWASP ZAP | baseline on http://127.0.0.1:3100: 7 alert types |
| Database | local: 56 migrations applied, repo RLS tests passed; advisors: supabase-mcp get_advisors, supabase-mcp get_advisors (condensed) |
| npm audit | admin: 2 (1 critical, 1 high)<br>audit-tooling: 0 (0 critical, 0 high) |

## Findings at a glance

| ID | Severity | Status | Area | Issue | Where |
|---|---|---|---|---|---|
| F-001 | critical | confirmed | dependency | Vulnerable dependency: next (admin) | admin/package-lock.json → next <=16.3.0-preview.10 |
| F-002 | critical | confirmed | secrets | Secret committed to the repository: Android signing keystore / key password hardcoded in Gradle | mobile/android/app/build.gradle.kts:37,39,41 |
| F-003 | critical | confirmed | secrets | Secret committed to the repository: Java/Android signing keystore committed to the repository | mobile/android/app/tester-release.jks |
| F-004 | high | confirmed | dependency | Vulnerable dependency: postcss (admin) | admin/package-lock.json → postcss <=8.5.22 |
| F-005 | medium | confirmed | accessibility | Background and foreground colors do not have a sufficient contrast ratio. | /home (mobile), /d (mobile), /login (mobile) |
| F-006 | medium | confirmed | accessibility | Document does not have a main landmark. | /home (mobile) |
| F-007 | medium | confirmed | database | Auth RLS Initialization Plan (12) | profiles, admins, user_attribution, channel_members, admin_channel_access, subscriptions, … |
| F-008 | medium | confirmed | database | Multiple Permissive Policies (8) | admin_channel_access, admins, channel_folders, channels, plans, post_items, posts, subscri… |
| F-009 | medium | confirmed | security | GitHub Actions step uses a mutable tag or branch reference. | .github/workflows/admin.yml:20, .github/workflows/admin.yml:21, .github/workflows/db-tests… |
| F-010 | medium | confirmed | security | Content Security Policy (CSP) Header Not Set | http://127.0.0.1:3100, http://127.0.0.1:3100/, http://127.0.0.1:3100/privacy, http://127.0… |
| F-011 | medium | confirmed | security | Missing Anti-clickjacking Header | http://127.0.0.1:3100, http://127.0.0.1:3100/, http://127.0.0.1:3100/privacy, http://127.0… |
| F-012 | medium | confirmed | seo | seo score 82 is below the target of 90 | /d (mobile) |
| F-013 | medium | potential | database | Extension in Public (1) | pg_net |
| F-014 | medium | potential | database | Public Can Execute SECURITY DEFINER Function (27) | ads_verified, can_manage_channel, can_post_in, can_read_media, can_upload_post_media, chan… |
| F-015 | medium | potential | database | Anonymous Access Policies (32) | job, job_run_details, ad_clicks, admin_channel_access, admins, analytics_events, app_mode,… |
| F-016 | medium | potential | database | Leaked Password Protection Disabled (1) | Supabase project settings |
| F-017 | low | confirmed | database | Unindexed foreign keys (28) | admin_channel_access, admins, analytics_events, audit_logs, channel_folders, channel_membe… |
| F-018 | low | confirmed | database | No Primary Key (1) | geo_blocked_ranges |
| F-019 | low | confirmed | database | Unused Index (1) | google_ads_events_queued |
| F-020 | low | confirmed | database | Auth DB Connection Strategy is not Percentage (1) | Supabase project settings |
| F-021 | low | confirmed | performance | Max Potential First Input Delay | /home (mobile), /d (mobile), /login (mobile), /privacy (mobile) |
| F-022 | low | confirmed | performance | Image elements do not have explicit `width` and `height` | /home (mobile) |
| F-023 | low | confirmed | performance | Reduce unused JavaScript | /home (mobile), /login (mobile), /privacy (mobile) |
| F-024 | low | confirmed | performance | Page prevented back/forward cache restoration | /home (mobile) |
| F-025 | low | confirmed | performance | Improve image delivery | /home (mobile), /login (mobile) |
| F-026 | low | confirmed | performance | LCP request discovery | /home (mobile) |
| F-027 | low | confirmed | performance | Legacy JavaScript | /home (mobile), /d (mobile), /login (mobile), /privacy (mobile) |
| F-028 | low | confirmed | performance | Network dependency tree | /home (mobile), /login (mobile), /privacy (mobile) |
| F-029 | low | confirmed | performance | Render-blocking requests | /home (mobile), /d (mobile), /login (mobile), /privacy (mobile) |
| F-030 | low | confirmed | performance | Time to Interactive | /login (mobile) |
| F-031 | low | confirmed | security | Server Leaks Information via "X-Powered-By" HTTP Response Header Field(s) | http://127.0.0.1:3100, http://127.0.0.1:3100/, http://127.0.0.1:3100/privacy, http://127.0… |
| F-032 | low | confirmed | security | X-Content-Type-Options Header Missing | http://127.0.0.1:3100, http://127.0.0.1:3100/privacy, http://127.0.0.1:3100/site/1-explore… |
| F-033 | low | confirmed | seo | robots.txt is not valid | /home (mobile), /d (mobile), /login (mobile), /privacy (mobile) |
| F-034 | low | confirmed | seo | Document does not have a meta description | /d (mobile) |
| F-035 | low | potential | database | RLS Enabled No Policy (12) | bunny_sync_settings, geo_blocked_ranges, partner_views, partners, push_auto, push_channel_… |
| F-036 | low | potential | database | Signed-In Users Can Execute SECURITY DEFINER Function (94) | admin_analytics, admin_buyers, admin_channel_creators, admin_channel_requests, admin_close… |
| F-037 | low | potential | secrets | Secret committed to the repository: Uncovered a GCP API key, which could lead to unauthorized access to Google Cloud services and data breaches. | mobile/android/app/google-services.json:18,37 |
| F-038 | low | potential | security | Edge Function creates a Supabase client with the service-role key, which bypasses Row Level Security. | supabase/functions/bunny-cleanup/index.ts:93, supabase/functions/bunny-stream-delete/index… |
| F-039 | info | potential | database | Public storage buckets: public, downloads | storage.buckets |
| F-040 | info | potential | security | Facebook OAuth detected | mobile/android/app/src/main/res/values/strings.xml:6 |
| F-041 | info | potential | security | Edge Function allows any origin (Access-Control-Allow-Origin "*"). | supabase/functions/bunny-cleanup/index.ts:15, supabase/functions/bunny-preview/index.ts:87… |

## Critical (3)

### F-001 · Vulnerable dependency: next (admin)

- **Severity:** critical · **Status:** confirmed · **Area:** dependency · **Tool:** npm-audit
- **Affected:** admin/package-lock.json → next <=16.3.0-preview.10
- **Explanation:** • Next.js: Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used • Next.js: Denial of Service in App Router using Server Actions • Next.js: SVG rejection bypass in the image optimization • Next.js: HttpOnly cookie exposure through internal response header on Next.js Edge runtime routes • Next.js: Cross-client response injection and disclosure in self-hosted Next.js applications forwarding fetched responses
- **Evidence:** https://github.com/advisories/GHSA-2464-fhr4-w9xw (affects >=10.0.0 <=15.5.27); https://github.com/advisories/GHSA-p3m5-59mp-jv5r (affects >=13.0.0 <=15.5.27); https://github.com/advisories/GHSA-7qx7-33qx-rqx2 (affects >=15.0.0 <=15.5.28); https://github.com/advisories/GHSA-f3mh-rxg3-f5g2 (affects >=15.0.0 <=15.5.28); https://github.com/advisories/GHSA-pc58-hwjq-p385 (affects <=15.5.28)
- **Potential impact:** Depends on whether the vulnerable feature is used; see each advisory. The installed version is within the affected range.
- **Recommended solution:** Fix: upgrade next to 15.5.29. Then run npm run build and the Playwright audit before deploying.
- **Retest:** `npm run audit:deps`

### F-002 · Secret committed to the repository: Android signing keystore / key password hardcoded in Gradle

- **Severity:** critical · **Status:** confirmed · **Area:** secrets · **Tool:** gitleaks
- **Affected:** mobile/android/app/build.gradle.kts:37,39,41
- **Explanation:** Gitleaks rule "android-signing-password" matched in Git history and current files. The repository is public, so anything committed (including in old commits) should be treated as exposed.
- **Evidence:** Value: REDACTED. Commits: 2f7b6242. First seen 2026-10-02.
- **Potential impact:** Anyone can sign an APK with the app's signing key and publish it as an 'update' that installs over the real app on users' phones (for sideloaded APKs).
- **Recommended solution:** Generate a new upload/signing key, store the keystore and passwords as GitHub Actions secrets (base64 keystore) and read them from environment variables in build.gradle.kts; remove the file from the repo and purge it from history (git filter-repo). For Play, use Play App Signing with a separate upload key.
- **Retest:** `npm run audit:gitleaks`

### F-003 · Secret committed to the repository: Java/Android signing keystore committed to the repository

- **Severity:** critical · **Status:** confirmed · **Area:** secrets · **Tool:** gitleaks
- **Affected:** mobile/android/app/tester-release.jks
- **Explanation:** Gitleaks rule "java-keystore-file" matched in current files. The repository is public, so anything committed (including in old commits) should be treated as exposed.
- **Evidence:** Value: REDACTED. 
- **Potential impact:** Anyone can sign an APK with the app's signing key and publish it as an 'update' that installs over the real app on users' phones (for sideloaded APKs).
- **Recommended solution:** Generate a new upload/signing key, store the keystore and passwords as GitHub Actions secrets (base64 keystore) and read them from environment variables in build.gradle.kts; remove the file from the repo and purge it from history (git filter-repo). For Play, use Play App Signing with a separate upload key.
- **Retest:** `npm run audit:gitleaks`

## High (1)

### F-004 · Vulnerable dependency: postcss (admin)

- **Severity:** high · **Status:** confirmed · **Area:** dependency · **Tool:** npm-audit
- **Affected:** admin/package-lock.json → postcss <=8.5.22
- **Explanation:** • PostCSS has XSS via Unescaped </style> in its CSS Stringify Output • PostCSS: Arbitrary file read and information disclosure via attacker-controlled sourceMappingURL in CSS comments • PostCSS: incomplete fix of GHSA-6g55-p6wh-862q — attacker-controlled sourceMappingURL reads arbitrary .map files when `from` is unset • PostCSS: Path Traversal in Previous Source Map Auto-Loading (sourceMappingURL) leads to Arbitrary .map File Disclosure
- **Evidence:** https://github.com/advisories/GHSA-qx2v-qp2m-jg93 (affects <8.5.10); https://github.com/advisories/GHSA-6g55-p6wh-862q (affects <=8.5.11); https://github.com/advisories/GHSA-fxqj-rqcc-2cmp (affects <=8.5.22); https://github.com/advisories/GHSA-r28c-9q8g-f849 (affects <=8.5.17)
- **Potential impact:** Depends on whether the vulnerable feature is used; see each advisory. The installed version is within the affected range.
- **Recommended solution:** Fix: upgrade next to 15.5.29. Then run npm run build and the Playwright audit before deploying.
- **Retest:** `npm run audit:deps`

## Medium (12)

### F-005 · Background and foreground colors do not have a sufficient contrast ratio.

- **Severity:** medium · **Status:** confirmed · **Area:** accessibility · **Tool:** lighthouse
- **Affected:** /home (mobile), /d (mobile), /login (mobile)
- **Explanation:** Lighthouse audit "color-contrast" (accessibility) did not pass.
- **Evidence:** <span class="text-2xl font-extrabold tracking-tight text-[#FF6A0D]">; <a href="https://play.google.com/store/apps/details?id=com.flixvault.app" class="inline-flex items-center gap-2 rounded-lg px-5 py-3 font-semibold shadow-l…">; <a class="mt-7 inline-flex items-center gap-1 rounded-lg border border-[#FF7A1A] px-…" href="/privacy">; <b class="text-[#FF6A0D]">
- **Potential impact:** Harder or impossible to use with assistive technology.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: color-contrast) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-006 · Document does not have a main landmark.

- **Severity:** medium · **Status:** confirmed · **Area:** accessibility · **Tool:** lighthouse
- **Affected:** /home (mobile)
- **Explanation:** Lighthouse audit "landmark-one-main" (accessibility) did not pass.
- **Evidence:** <html lang="en">
- **Potential impact:** Harder or impossible to use with assistive technology.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: landmark-one-main) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-007 · Auth RLS Initialization Plan (12)

- **Severity:** medium · **Status:** confirmed · **Area:** database · **Tool:** supabase-advisor
- **Affected:** profiles, admins, user_attribution, channel_members, admin_channel_access, subscriptions, consents, reports
- **Explanation:** Table `public.profiles` policy `profiles_select` re-evaluates auth.<function>() for each row; wrap it as (select auth.<function>())
- **Evidence:** Supabase Performance Advisor, live project. e.g. Table `public.profiles` policy `profiles_select` re-evaluates auth.<function>() for each row; wrap it as (select auth.<function>())
- **Potential impact:** Slower queries as tables grow.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-008 · Multiple Permissive Policies (8)

- **Severity:** medium · **Status:** confirmed · **Area:** database · **Tool:** supabase-advisor
- **Affected:** admin_channel_access, admins, channel_folders, channels, plans, post_items, posts, subscriptions
- **Explanation:** Table `public.admin_channel_access` has multiple permissive policies for the same role and action (SELECT: admin_channel_access_owner, admin_channel_access_self)
- **Evidence:** Supabase Performance Advisor, live project. e.g. Table `public.admin_channel_access` has multiple permissive policies for the same role and action (SELECT: admin_channel_access_owner, admin_channel_access_self)
- **Potential impact:** Slower queries as tables grow.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-009 · GitHub Actions step uses a mutable tag or branch reference.

- **Severity:** medium · **Status:** confirmed · **Area:** security · **Tool:** semgrep
- **Affected:** .github/workflows/admin.yml:20, .github/workflows/admin.yml:21, .github/workflows/db-tests.yml:13, .github/workflows/mobile.yml:15, .github/workflows/mobile.yml:17, .github/workflows/mobile.yml:22, .github/workflows/mobile.yml:54, .github/workflows/supabase-deploy.yml:17, .github/workflows/supabase-deploy.yml:18
- **Explanation:** GitHub Actions step uses a mutable tag or branch reference. Tags and branch names can be silently repointed by the action owner, enabling supply-chain attacks — as seen in the trivy-action and kics-github-action compromises. Pin the reference to a full 40-character commit SHA instead, e.g. `uses: actions/checkout@8ade135a41bc03ea155e62e844d188df1ea18608`.
- **Evidence:** Rule audit..cache.semgrep-community.yaml.github-actions.security.github-actions-mutable-action-tag (CWE-1357: Reliance on Insufficiently Trustworthy Component), 9 location(s).; requires login
- **Potential impact:** Impact rated HIGH by the rule author.
- **Recommended solution:** See https://docs.github.com/en/actions/security-guides/security-hardening-for-github-actions#using-third-party-actions. Review each location and fix or record a triage decision.
- **Retest:** `npm run audit:semgrep`

### F-010 · Content Security Policy (CSP) Header Not Set

- **Severity:** medium · **Status:** confirmed · **Area:** security · **Tool:** zap
- **Affected:** http://127.0.0.1:3100, http://127.0.0.1:3100/, http://127.0.0.1:3100/privacy, http://127.0.0.1:3100/report-content, http://127.0.0.1:3100/terms
- **Explanation:** Content Security Policy (CSP) is an added layer of security that helps to detect and mitigate certain types of attacks, including Cross Site Scripting (XSS) and data injection attacks. These attacks are used for everything from data theft to site defacement or distribution of malware. CSP provides a set of standard HTTP headers that allow website owners to declare approved sources of content that browsers should be allowed to load on that page — covered types are JavaScript, CSS, HTML frames, fonts, images and embeddable objects such as Java applets, ActiveX, audio and video files.
- **Evidence:** ZAP baseline scan, rule 10038, confidence high.  CWE-693.
- **Potential impact:** See explanation.
- **Recommended solution:** Ensure that your web server, application server, load balancer, etc. is configured to set the Content-Security-Policy header. In this app: add the header in admin/next.config.ts → headers() (e.g. Content-Security-Policy, X-Frame-Options: DENY / frame-ancestors 'none', X-Content-Type-Options: nosniff, poweredByHeader: false).
- **Retest:** `npm run audit:zap`

### F-011 · Missing Anti-clickjacking Header

- **Severity:** medium · **Status:** confirmed · **Area:** security · **Tool:** zap
- **Affected:** http://127.0.0.1:3100, http://127.0.0.1:3100/, http://127.0.0.1:3100/privacy, http://127.0.0.1:3100/report-content, http://127.0.0.1:3100/terms
- **Explanation:** The response does not protect against 'ClickJacking' attacks. It should include either Content-Security-Policy with 'frame-ancestors' directive or X-Frame-Options.
- **Evidence:** ZAP baseline scan, rule 10020, confidence medium.  CWE-1021.
- **Potential impact:** See explanation.
- **Recommended solution:** Modern Web browsers support the Content-Security-Policy and X-Frame-Options HTTP headers. Ensure one of them is set on all web pages returned by your site/app. If you expect the page to be framed only by pages on your server (e.g. it's part of a FRAMESET) then you'll want to use SAMEORIGIN, otherwise if you never expect the page to be framed, you should use DENY. Alternatively consider implementing Content Security Policy's "frame-ancestors" directive. In this app: add the header in admin/next.config.ts → headers() (e.g. Content-Security-Policy, X-Frame-Options: DENY / frame-ancestors 'none', X-Content-Type-Options: nosniff, poweredByHeader: false).
- **Retest:** `npm run audit:zap`

### F-012 · seo score 82 is below the target of 90

- **Severity:** medium · **Status:** confirmed · **Area:** seo · **Tool:** lighthouse
- **Affected:** /d (mobile)
- **Explanation:** Lighthouse seo score for this page is under the agreed budget in audit/config/lighthouse.config.mjs.
- **Evidence:** Score 82/100. Report: audit/reports/lighthouse/mobile-d.html
- **Potential impact:** Lower search visibility.
- **Recommended solution:** Fix the failing audits listed for this page below (and in the Lighthouse HTML report).
- **Retest:** `npm run audit:performance`

### F-013 · Extension in Public (1)

- **Severity:** medium · **Status:** potential · **Area:** database · **Tool:** supabase-advisor
- **Affected:** pg_net
- **Explanation:** Detects extensions installed in the \`public\` schema.
- **Evidence:** Supabase Security Advisor, live project. e.g. Extension `pg_net` is installed in the public schema. Move it to another schema.
- **Potential impact:** Data or functions may be reachable by more users than intended.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-014 · Public Can Execute SECURITY DEFINER Function (27)

- **Severity:** medium · **Status:** potential · **Area:** database · **Tool:** supabase-advisor
- **Affected:** ads_verified, can_manage_channel, can_post_in, can_read_media, can_upload_post_media, channel_visible, download_page_config, free_mode, geo_blocked, google_ads_install_trigger, google_ads_on, google_ads_payment_trigger, has_ads_access, is_admin, is_channel_creator … +12
- **Explanation:** Detects `SECURITY DEFINER` functions that are callable without signing in. Revoke `EXECUTE`, switch the function to `SECURITY INVOKER`, or move it out of your exposed API schema if it is not meant to be public.
- **Evidence:** Supabase Security Advisor, live project. e.g. Function `public.ads_verified()` can be executed by the `anon` role as a `SECURITY DEFINER` function via `/rest/v1/rpc/ads_verified`. Revoke `EXECUTE` or switch it to `SECURITY INVOKER` if that is not intentional.
- **Potential impact:** Data or functions may be reachable by more users than intended.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-015 · Anonymous Access Policies (32)

- **Severity:** medium · **Status:** potential · **Area:** database · **Tool:** supabase-advisor
- **Affected:** job, job_run_details, ad_clicks, admin_channel_access, admins, analytics_events, app_mode, audit_logs, channel_folders, channel_members, channels, cloud_files, consents, google_ads_events, google_ads_settings … +17
- **Explanation:** Detects row level security (RLS) policies that allow access to anonymous users.
- **Evidence:** Supabase Security Advisor, live project. e.g. https://supabase.com/docs/guides/database/database-advisors?queryGroups=lint&lint=0012_auth_allow_anonymous_sign_ins
- **Potential impact:** Data or functions may be reachable by more users than intended.
- **Recommended solution:** Follow Table `cron.job` has policies enforced on roles that allow access to anonymous users. Policies include `{cron_job_policy}`. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-016 · Leaked Password Protection Disabled (1)

- **Severity:** medium · **Status:** potential · **Area:** database · **Tool:** supabase-advisor
- **Affected:** Supabase project settings
- **Explanation:** Leaked password protection is currently disabled.
- **Evidence:** Supabase Security Advisor, live project. e.g. Supabase Auth prevents the use of compromised passwords by checking against HaveIBeenPwned.org. Enable this feature to enhance security.
- **Potential impact:** Data or functions may be reachable by more users than intended.
- **Recommended solution:** Follow https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

## Low (22)

### F-017 · Unindexed foreign keys (28)

- **Severity:** low · **Status:** confirmed · **Area:** database · **Tool:** supabase-advisor
- **Affected:** admin_channel_access, admins, analytics_events, audit_logs, channel_folders, channel_members, channels, cloud_files, consents, installs, meta_events, payment_orders, plan_requests, posts, profiles … +5
- **Explanation:** Table `public.admin_channel_access` foreign key on `channel_id` has no covering index
- **Evidence:** Supabase Performance Advisor, live project. e.g. Table `public.admin_channel_access` foreign key on `channel_id` has no covering index
- **Potential impact:** Slower queries as tables grow.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-018 · No Primary Key (1)

- **Severity:** low · **Status:** confirmed · **Area:** database · **Tool:** supabase-advisor
- **Affected:** geo_blocked_ranges
- **Explanation:** Table `public.geo_blocked_ranges` does not have a primary key
- **Evidence:** Supabase Performance Advisor, live project. e.g. Table `public.geo_blocked_ranges` does not have a primary key
- **Potential impact:** Slower queries as tables grow.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0004_no_primary_key. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-019 · Unused Index (1)

- **Severity:** low · **Status:** confirmed · **Area:** database · **Tool:** supabase-advisor
- **Affected:** google_ads_events_queued
- **Explanation:** Index `google_ads_events_queued` on `public.google_ads_events` has not been used
- **Evidence:** Supabase Performance Advisor, live project. e.g. Index `google_ads_events_queued` on `public.google_ads_events` has not been used
- **Potential impact:** Slower queries as tables grow.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-020 · Auth DB Connection Strategy is not Percentage (1)

- **Severity:** low · **Status:** confirmed · **Area:** database · **Tool:** supabase-advisor
- **Affected:** Supabase project settings
- **Explanation:** Auth server is configured to use at most 10 connections; switch to a percentage-based allocation
- **Evidence:** Supabase Performance Advisor, live project. e.g. Auth server is configured to use at most 10 connections; switch to a percentage-based allocation
- **Potential impact:** Slower queries as tables grow.
- **Recommended solution:** Follow https://supabase.com/docs/guides/deployment/going-into-prod. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-021 · Max Potential First Input Delay

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile), /d (mobile), /login (mobile), /privacy (mobile)
- **Explanation:** Lighthouse audit "max-potential-fid" (performance) did not pass.
- **Evidence:** 230 ms
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: max-potential-fid) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-022 · Image elements do not have explicit `width` and `height`

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile)
- **Explanation:** Lighthouse audit "unsized-images" (performance) did not pass.
- **Evidence:** http://127.0.0.1:3100/site/1-explore.jpg
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: unsized-images) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-023 · Reduce unused JavaScript

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile), /login (mobile), /privacy (mobile)
- **Explanation:** Lighthouse audit "unused-javascript" (performance) did not pass.
- **Evidence:** Est savings of 20 KiB; http://127.0.0.1:3100/_next/static/chunks/4bd1b696-c023c6e3521b1417.js; http://127.0.0.1:3100/_next/static/chunks/255-ce8c7c75002f810b.js
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: unused-javascript) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-024 · Page prevented back/forward cache restoration

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile)
- **Explanation:** Lighthouse audit "bf-cache" (performance) did not pass.
- **Evidence:** 2 failure reasons
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: bf-cache) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-025 · Improve image delivery

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile), /login (mobile)
- **Explanation:** Lighthouse audit "image-delivery-insight" (performance) did not pass.
- **Evidence:** Est savings of 60 KiB; http://127.0.0.1:3100/site/1-explore.jpg; http://127.0.0.1:3100/site/icon.png; http://127.0.0.1:3100/site/logo.png
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: image-delivery-insight) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-026 · LCP request discovery

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile)
- **Explanation:** Lighthouse audit "lcp-discovery-insight" (performance) did not pass.
- **Evidence:** score 0
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: lcp-discovery-insight) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-027 · Legacy JavaScript

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile), /d (mobile), /login (mobile), /privacy (mobile)
- **Explanation:** Lighthouse audit "legacy-javascript-insight" (performance) did not pass.
- **Evidence:** Est savings of 12 KiB; http://127.0.0.1:3100/_next/static/chunks/255-ce8c7c75002f810b.js
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: legacy-javascript-insight) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-028 · Network dependency tree

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile), /login (mobile), /privacy (mobile)
- **Explanation:** Lighthouse audit "network-dependency-tree-insight" (performance) did not pass.
- **Evidence:** score 0
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: network-dependency-tree-insight) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-029 · Render-blocking requests

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /home (mobile), /d (mobile), /login (mobile), /privacy (mobile)
- **Explanation:** Lighthouse audit "render-blocking-insight" (performance) did not pass.
- **Evidence:** Est savings of 140 ms; http://127.0.0.1:3100/_next/static/css/22e2298b41e5b7f7.css; http://127.0.0.1:3100/_next/static/css/3f576feea12eb2b6.css
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: render-blocking-insight) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-030 · Time to Interactive

- **Severity:** low · **Status:** confirmed · **Area:** performance · **Tool:** lighthouse
- **Affected:** /login (mobile)
- **Explanation:** Lighthouse audit "interactive" (performance) did not pass.
- **Evidence:** 5.5 s
- **Potential impact:** Slower loading or wasted bandwidth.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: interactive) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-031 · Server Leaks Information via "X-Powered-By" HTTP Response Header Field(s)

- **Severity:** low · **Status:** confirmed · **Area:** security · **Tool:** zap
- **Affected:** http://127.0.0.1:3100, http://127.0.0.1:3100/, http://127.0.0.1:3100/privacy, http://127.0.0.1:3100/report-content, http://127.0.0.1:3100/terms
- **Explanation:** The web/application server is leaking information via one or more "X-Powered-By" HTTP response headers. Access to such information may facilitate attackers identifying other frameworks/components your web application is reliant upon and the vulnerabilities such components may be subject to.
- **Evidence:** ZAP baseline scan, rule 10037, confidence medium. Example: x-powered-by: Next.js CWE-497.
- **Potential impact:** See explanation.
- **Recommended solution:** Ensure that your web server, application server, load balancer, etc. is configured to suppress "X-Powered-By" headers. In this app: add the header in admin/next.config.ts → headers() (e.g. Content-Security-Policy, X-Frame-Options: DENY / frame-ancestors 'none', X-Content-Type-Options: nosniff, poweredByHeader: false).
- **Retest:** `npm run audit:zap`

### F-032 · X-Content-Type-Options Header Missing

- **Severity:** low · **Status:** confirmed · **Area:** security · **Tool:** zap
- **Affected:** http://127.0.0.1:3100, http://127.0.0.1:3100/privacy, http://127.0.0.1:3100/site/1-explore.jpg, http://127.0.0.1:3100/site/2-cloud.jpg, http://127.0.0.1:3100/site/icon.png
- **Explanation:** The Anti-MIME-Sniffing header X-Content-Type-Options was not set to 'nosniff'. This allows older versions of Internet Explorer and Chrome to perform MIME-sniffing on the response body, potentially causing the response body to be interpreted and displayed as a content type other than the declared content type. Current (early 2014) and legacy versions of Firefox will use the declared content type (if one is set), rather than performing MIME-sniffing.
- **Evidence:** ZAP baseline scan, rule 10021, confidence medium.  CWE-693.
- **Potential impact:** This issue still applies to error type pages (401, 403, 500, etc.) as those pages are often still affected by injection issues, in which case there is still concern for browsers sniffing pages away from their actual content type. At "High" threshold this scan rule will not alert on client or server error responses.
- **Recommended solution:** Ensure that the application/web server sets the Content-Type header appropriately, and that it sets the X-Content-Type-Options header to 'nosniff' for all web pages. If possible, ensure that the end user uses a standards-compliant and modern web browser that does not perform MIME-sniffing at all, or that can be directed by the web application/web server to not perform MIME-sniffing. In this app: add the header in admin/next.config.ts → headers() (e.g. Content-Security-Policy, X-Frame-Options: DENY / frame-ancestors 'none', X-Content-Type-Options: nosniff, poweredByHeader: false).
- **Retest:** `npm run audit:zap`

### F-033 · robots.txt is not valid

- **Severity:** low · **Status:** confirmed · **Area:** seo · **Tool:** lighthouse
- **Affected:** /home (mobile), /d (mobile), /login (mobile), /privacy (mobile)
- **Explanation:** Lighthouse audit "robots-txt" (seo) did not pass.
- **Evidence:** 1 error found
- **Potential impact:** Search engines may index or present the page poorly.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: robots-txt) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-034 · Document does not have a meta description

- **Severity:** low · **Status:** confirmed · **Area:** seo · **Tool:** lighthouse
- **Affected:** /d (mobile)
- **Explanation:** Lighthouse audit "meta-description" (seo) did not pass.
- **Evidence:** score 0
- **Potential impact:** Search engines may index or present the page poorly.
- **Recommended solution:** See https://developer.chrome.com/docs/lighthouse/ (audit id: meta-description) and the page's Lighthouse HTML report.
- **Retest:** `npm run audit:performance`

### F-035 · RLS Enabled No Policy (12)

- **Severity:** low · **Status:** potential · **Area:** database · **Tool:** supabase-advisor
- **Affected:** bunny_sync_settings, geo_blocked_ranges, partner_views, partners, push_auto, push_channel_auto, push_deliveries, push_messages, push_nonbuyer_msgs, push_notified_posts, push_settings, push_tokens
- **Explanation:** Detects cases where row level security (RLS) has been enabled on a table but no RLS policies have been created.
- **Evidence:** Supabase Security Advisor, live project. e.g. Table `public.bunny_sync_settings` has RLS enabled, but no policies exist
- **Potential impact:** Data or functions may be reachable by more users than intended.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-036 · Signed-In Users Can Execute SECURITY DEFINER Function (94)

- **Severity:** low · **Status:** potential · **Area:** database · **Tool:** supabase-advisor
- **Affected:** admin_analytics, admin_buyers, admin_channel_creators, admin_channel_requests, admin_close_support_request, admin_dashboard, admin_list_admins, admin_mark_payment_paid, admin_meta_events, admin_meta_health, admin_meta_test_event, admin_notif_stats, admin_open_support_requests, admin_partner_new_key, admin_partner_set_enabled … +79
- **Explanation:** Detects `SECURITY DEFINER` functions that are callable by signed-in users. Revoke `EXECUTE`, switch the function to `SECURITY INVOKER`, or move it out of your exposed API schema if signed-in users should not call it.
- **Evidence:** Supabase Security Advisor, live project. e.g. Function `public.admin_analytics(p_from timestamp with time zone, p_to timestamp with time zone)` can be executed by the `authenticated` role as a `SECURITY DEFINER` function via `/rest/v1/rpc/admin_analytics`. Revoke `E
- **Potential impact:** Data or functions may be reachable by more users than intended.
- **Recommended solution:** Follow https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable. Write the change as a new migration in supabase/migrations and run supabase/tests/run_tests.sh before applying it.
- **Reviewer note:** Reviewed: all 46 admin_* SECURITY DEFINER functions check is_admin()/is_owner() inside the function body (static check in run-db-audit). Revoking EXECUTE from authenticated would still be defence in depth.
- **Retest:** `npm run audit:db  (or Supabase dashboard → Advisors)`

### F-037 · Secret committed to the repository: Uncovered a GCP API key, which could lead to unauthorized access to Google Cloud services and data breaches.

- **Severity:** low · **Status:** potential · **Area:** secrets · **Tool:** gitleaks
- **Affected:** mobile/android/app/google-services.json:18,37
- **Explanation:** Gitleaks rule "gcp-api-key" matched in Git history and current files. The repository is public, so anything committed (including in old commits) should be treated as exposed.
- **Evidence:** Value: REDACTED. Commits: 43e58a22. First seen 2026-11-21.
- **Potential impact:** The credential can be used by anyone who reads the repository.
- **Recommended solution:** Rotate/revoke the credential first, then move it to a secret store (GitHub/Vercel/Supabase secrets) and purge it from Git history.
- **Reviewer note:** Firebase Android API keys ship inside every APK and are identifiers, not secrets. Risk is abuse of the key if it is not restricted to the app's package name + SHA-1 in Google Cloud Console.
- **Retest:** `npm run audit:gitleaks`

### F-038 · Edge Function creates a Supabase client with the service-role key, which bypasses Row Level Security.

- **Severity:** low · **Status:** potential · **Area:** security · **Tool:** semgrep
- **Affected:** supabase/functions/bunny-cleanup/index.ts:93, supabase/functions/bunny-stream-delete/index.ts:57, supabase/functions/bunny-stream-status/index.ts:49, supabase/functions/bunny-stream-sync/index.ts:55, supabase/functions/delete-account/index.ts:32, supabase/functions/google-ads-send/index.ts:111, supabase/functions/partner-feed/index.ts:90, supabase/functions/play-report/index.ts:46, supabase/functions/push-send/index.ts:151, supabase/functions/upi-webhook/index.ts:68
- **Explanation:** Edge Function creates a Supabase client with the service-role key, which bypasses Row Level Security. Every request path must verify the caller (JWT, webhook signature or shared secret) before using it.
- **Evidence:** Rule audit.config.semgrep.edge-function-service-role-client (CWE-285), 10 location(s).; requires login
- **Potential impact:** See explanation.
- **Recommended solution:** Review each location and fix or record a triage decision.
- **Retest:** `npm run audit:semgrep`

## Info (3)

### F-039 · Public storage buckets: public, downloads

- **Severity:** info · **Status:** potential · **Area:** database · **Tool:** db-local
- **Affected:** storage.buckets
- **Explanation:** Files in a public bucket are downloadable by anyone with the URL.
- **Evidence:** storage.buckets.public = true
- **Potential impact:** Only an issue if private files are uploaded there.
- **Recommended solution:** Confirm only public assets (icons, APKs) go in these buckets.
- **Retest:** `npm run audit:db`

### F-040 · Facebook OAuth detected

- **Severity:** info · **Status:** potential · **Area:** security · **Tool:** semgrep
- **Affected:** mobile/android/app/src/main/res/values/strings.xml:6
- **Explanation:** Facebook OAuth detected
- **Evidence:** Rule audit..cache.semgrep-community.generic.secrets.security.detected-facebook-oauth (CWE-798: Use of Hard-coded Credentials), 1 location(s). Matched value not shown.
- **Potential impact:** Impact rated MEDIUM by the rule author.
- **Recommended solution:** See https://owasp.org/Top10/A07_2021-Identification_and_Authentication_Failures. Review each location and fix or record a triage decision.
- **Reviewer note:** facebook_app_id / facebook_client_token: the Facebook SDK requires both to be embedded in the app and Meta documents the client token as non-secret. Not the app secret.
- **Retest:** `npm run audit:semgrep`

### F-041 · Edge Function allows any origin (Access-Control-Allow-Origin "*").

- **Severity:** info · **Status:** potential · **Area:** security · **Tool:** semgrep
- **Affected:** supabase/functions/bunny-cleanup/index.ts:15, supabase/functions/bunny-preview/index.ts:87, supabase/functions/bunny-stream-create/index.ts:16, supabase/functions/bunny-stream-delete/index.ts:13, supabase/functions/bunny-stream-status/index.ts:12, supabase/functions/bunny-stream-sync/index.ts:16, supabase/functions/bunny-stream-url/index.ts:13, supabase/functions/cloud-delete/index.ts:12, supabase/functions/cloud-download-url/index.ts:11, supabase/functions/cloud-upload/index.ts:11, supabase/functions/delete-account/index.ts:6, supabase/functions/push-send/index.ts:15
- **Explanation:** Edge Function allows any origin (Access-Control-Allow-Origin "*"). Fine for public, token-authenticated APIs; review for endpoints that rely on cookies.
- **Evidence:** Rule audit.config.semgrep.edge-function-wildcard-cors (CWE-942), 12 location(s).; requires login
- **Potential impact:** See explanation.
- **Recommended solution:** Review each location and fix or record a triage decision.
- **Reviewer note:** Edge functions authenticate with the Authorization header (Supabase JWT), not cookies, so a wildcard origin does not let other sites act as the user.
- **Retest:** `npm run audit:semgrep`

## Appendix: false positives, duplicates and accepted risks (8)

Matched a decision in audit/config/triage.json, so they are not counted above.

| Status | Tool | Issue | Where | Note |
|---|---|---|---|---|
| false_positive | semgrep | Detected the use of a regular expression `^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$` which appears to be vulnerable to a Regular expression Denial-o | admin/app/(panel)/payments/actions.ts:58 | ^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$: every repetition starts with a literal '.', so the groups cannot overlap and matching is linear. Reviewed 2026-12-11. |
| duplicate | semgrep | A gitleaks generic-api-key was detected which attempts to identify hard-coded credentials. | mobile/android/app/google-services.json:18, mobile/android/app/google-services.j | Same Firebase key Gitleaks reports. |
| duplicate | semgrep | Google API Key Detected | mobile/android/app/google-services.json:18, mobile/android/app/google-services.j | Same Firebase key Gitleaks reports. |
| duplicate | semgrep | Google Cloud API Key detected | mobile/android/app/google-services.json:18, mobile/android/app/google-services.j | Same Firebase key Gitleaks reports. |
| duplicate | semgrep | A gitleaks gcp-api-key was detected which attempts to identify hard-coded credentials. | mobile/android/app/google-services.json:18, mobile/android/app/google-services.j | Same Firebase key Gitleaks reports. |
| false_positive | zap | Absence of Anti-CSRF Tokens | http://127.0.0.1:3100/delete-account, http://127.0.0.1:3100/report-content | Next.js server actions reject cross-site POSTs by comparing the Origin and Host headers, so form tokens are not needed. Reviewed 2026-12-11. |
| accepted_risk | zap | Content-Type Header Missing | http://127.0.0.1:3100/robots.txt | robots.txt / empty responses without Content-Type on the local server; no security impact. |
| false_positive | zap | User Controllable HTML Element Attribute (Potential XSS) | http://127.0.0.1:3100/delete-account, http://127.0.0.1:3100/report-content | ZAP saw a form value echoed back into a value attribute. React escapes attribute values; the Playwright test 'error parameter cannot inject markup' covers this. Reviewed 2026-12-11. |
