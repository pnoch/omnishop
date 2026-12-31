# Handover — OmniShop (continue in a new session)

**Updated:** 2026-12-31 · **Version:** `5.32.69` · **Android:** versionCode 80
**Repo:** `/home/pnoch/Development/omnishop` · `git status -sb` and `git log -1` show the current checkout.
**CI baseline:** `aa035ec9` passed check, docker, and rust in [run 52038948144](https://github.com/pnoch/omnishop/actions/runs/52038948144).

Read this first, then `AGENTS.md` (canonical rules) and `CHANGELOG.md`
(release history). If they disagree, `AGENTS.md` wins.

---

## 0. The sixty-second version

- Expo/React Native app + Express/tRPC/Drizzle/MySQL server + Tauri desktop
  companion. Local-first when signed out; syncs when signed in.
- **4,939 tests** (671 passing files, 113 DB-gated skips). Run `pnpm verify` before
  every push; CI adds the browser, Expo and desktop E2E gates. Docs are tested too.
- **Before every push: `pnpm verify`.** CI adds the browser, Expo and desktop
  E2E gates. Docs are tested too.
- **Outstanding:** coordinate production credential rotation with the backup job, Play Console, Firebase/FCM, Google
  and Apple OAuth, `ERROR_REPORTING_DSN`, and an off-site backup target.
- **Local Android build** (rebuilt 2026-12-31 with the redesigned shopping UI,
  matching, delivery and Play-readiness updates): AAB `b5071e38…`, APK
  `e674e074…`, versionCode 80, preflight 12/12 including bundletool, and the
  Android 15 x86_64 device check passed with background refresh running. The
  build has **not** been uploaded to Play and has no Firebase push config.
- **Play launch decision:** personal account under Panoch Stitsart, developer
  name `SiamCreations`. New personal accounts need 12 testers for 14 continuous
  days of closed testing before production; the run kit is
  `docs/closed-testing.md`.
- **Search/Discover are deliberately separate.** Discover already combines
  search and browse; `/search` is the deep-link/desktop route. Do not merge
  without tester evidence.
- **Do not unify the three listing-merge rules.** They look alike and are not
  (`AGENTS.md`).
- **Keep one server replica.** Rate limits are in-process; production refuses
  `RATE_LIMIT_REPLICAS`/`WEB_CONCURRENCY` > 1.

---

## 1. Where things stand

| Check | Result |
| --- | --- |
| `pnpm check` / `pnpm check:desktop` | 0 TypeScript errors |
| `pnpm lint` | 0 warnings (build fails on warnings) |
| `pnpm test` | 671 passing files, **4,939 passed**, 113 skipped (DB-gated) |
| `pnpm test:db` | 22 files / 116 tests (needs MySQL, §7) |
| `pnpm --dir desktop test` | 89 files, 411 tests |
| `pnpm test:rust` | 130 desktop Tauri tests pass |
| Coverage | 84.7% stmts / 77.1% branch / 84.7% func / 87.1% lines (gates 70/66/71.5/71) |
| Expo gate | `pnpm check:expo` clean (native module versions match SDK 58) |
| Browser gates | layout 28 routes × 4 widths · contrast 7 × 2 · accessibility 11 routes × 2 viewports · desktop audit · desktop E2E 9 steps · smoke · E2E 8 steps · shared-watchlist E2E · bundle budget (700 KB) |
| Production | `/api/healthz` 200 `db: ok` · warmer `lastOk: true`, ~50 s ticks · `pnpm smoke:prod` 6/6 · `errorReporting: false` |
| Database | **37 migrations applied** (37 files; see §8), 25 tables |
| Releases | app + desktop **v5.32.69**; desktop 14 assets; `android-latest` versionCode 80 |
| Local Android | AAB `b5071e38…`, APK `e674e074…`; preflight 12/12; Android 15 device check passed |
| Backups | newest `omnishop-20261226-022852.sql.gz.enc`; rolling release holds 7; a separate publish job restores every dump into a scratch MySQL before attaching it |

---

## 2. Start here — pick one

**A. Credentials arrived** (the only path to launch) → §5, in order. The Play
Console account has the longest lead time; start it first.

**B. You want to improve code** → §6. The dependency and coverage work is
done; what remains is one product call, docs, LICENSE and scaling debt.

**C. Something is broken** → §8 lists every failure mode that cost time here,
with its fix.

---

## 3. What was built recently (most recent first)

- **Production deployment and release hardening (2026-12-31).** Fast-forwarded
  `main` and deployed the redesigned shopping release to Railway; CI passes all
  jobs including DB, budget, accessibility, desktop and shared-watchlist E2E.
  Fixed production audit advisories, moved bundled product photos to WebP
  assets to restore the web budget, restored the Discover H1, tightened budget
  range parsing to avoid version/model false positives, and refreshed the
  signed Android APK/AAB and preflight.
- **Android and Play readiness (2026-12-31).** Updated the Play listing to the
  current shopping app (33 distributors plus direct stores, 28 retail
  categories, exact variants, used car parts, 44 currencies and delivery
  comparisons), expanded the privacy policy for direct-store category lookups,
  used-parts forwarding and local recent activity, refreshed the data-safety
  audit and closed-testing script, regenerated store images, fixed the Android
  device-check navigation for the redesigned Home, rebuilt signed APK/AAB
  (preflight 12/12 including bundletool), and passed the Android 15 device
  check. Remote push remains unconfigured pending Firebase/FCM inputs.
- **Android rebuilt for launch (2026-12-27).** New signed AAB `0f3e9ea3…` and
  APK `0635597a…` at versionCode 80 with the latest app JS. Preflight 12/12
  including bundletool; the temporary x86_64 APK passed the Android 14 device
  check and the foreground service was already running after launch
  reconciliation. Remote push remains unconfigured.
- **Pre-launch reliability audit (2026-12-27).** Fixed background refresh
  edge cases: the Android-only section is hidden on web/iOS, Manual check
  intervals block it, switching to Manual or clearing all local data stops the
  foreground service, and the service is reconciled on launch/foreground when
  persisted enabled. Made `pnpm smoke:a11y` self-contained by serving the
  exported SPA and added it to CI. Layout, contrast, desktop, E2E and smoke
  gates pass.
- **App-wide UX review (2026-12-26).** Captured the production app at 390 and
  1024 px with seeded data. Fixed tablet Watchlist cards truncating names
  (two-column threshold 1000 → 1200) and the phone Watchlist button truncating
  “Sourcing sheet” (visible label is now “Sourcing”; accessibility label keeps
  the full name). Then added a 44 px “more sections” chevron in its own gutter
  for the Settings chip row, and hid the dead Rates change/sparkline column when
  there is no history (one explanation instead of twelve dashes). Remaining
  The Alerts FAB is now a visible “Add product” pill, Drops says “Best of N
  distributors”, and Settings drops the duplicate “Signed out” sentence, adds
  the “Last checked:” colon and hides the back arrow on wide layouts. The
  product hero keeps `resizeMode="contain"` (the source guard forbids cropping)
  with a shorter 180 px frame on phones, and wide Watchlist header actions now
  carry Share/Import/Add labels. No further UX findings from this review.
- **Dependency refresh + launch kit (2026-12-24/26).** Expo 58.1.5, tRPC
  11.37.2, Tauri 2.13.1, playwright-rs 0.22 and safe minor/patch updates are on
  `main`; the semver advisory is cleared, the rollback runbook is in
  `docs/releasing.md`, and the smoke workflow retries transient failures. Added
  `docs/closed-testing.md`, the personal-account Play decision and a
  proprietary `LICENSE` under Panoch Stitsart.
- **Android rebuilt after the dependency refresh and UX review (2026-12-26).**
  Final AAB `d9959f7f…` and APK `d0395115…`; preflight 12/12 including
  bundletool and the API 34 device check pass. `android-latest` holds the new
  hashes.
- **Play data-safety audit (2026-12-13).** `docs/play-data-safety-audit.md`
  inventories every stored/transmitted data type against the Data safety form.
  Fixed disclosures for account IDs, search queries, AI keys/prompts,
  marketplace cookies, imported files, crash-report routing and backups that
  outlive deletion; `app/privacy.tsx` and the Play answers are updated.
- **Production smoke alerting (2026-12-13).** The hourly + push-triggered
  workflow opens one GitHub issue on failure, comments on repeat failures and
  closes it on recovery. The success path was verified with no issue noise.
- **Android rebuilt for the UI changes (2026-12-13).** The Drops/Rates work
  landed after the previous AAB, so APK/AAB were rebuilt at versionCode 80:
  preflight 12/12 (including bundletool), signing identity preserved, and the
  x86_64 device check passed on Android 14. `android-latest` has the new hashes.
- **Rates compact list (2026-12-13).** Phones (<600 px) show one compact row per
  currency — code, per-USD rate, change and sparkline; tablet/desktop keep the
  12-currency grid. Shared formatting/sparkline helpers; list/grid tests pass.
- **Movers grouped by product (2026-12-13).** Drops groups per-distributor rows
  into one row per product: best distributor/drop, `N distributors`, grouped
  share text. `computeLocalDropGroups` limits products, not rows; mobile,
  Home leaderboard and desktop use the shared `DropGroup` model.
- **Desktop E2E (2026-12-12).** `pnpm e2e:desktop` drives the built Tauri web
  bundle in Chromium: navigation, watchlist → product detail, alerts, Plan
  order, Sourcing, a persisted currency change, search modal and Rates/Drops.
  9/9 steps; CI runs it after `audit:desktop`.
- **OAuth split complete (2026-12-12).** `server/_core/oauth.ts` is a 13-line
  registrar (was 1,141). Email routes (`oauth-email-routes.ts`), provider routes
  (`oauth-provider-routes.ts`), shared helpers (`oauth-common.ts`), state
  (`oauth-state.ts`) and tickets (`oauth-tickets.ts`) are separate; all 39
  OAuth tests and source guards pass.
- **Auth + API coverage (2026-12-12).** `hooks/auth-api.ts` 23.2% → 92.0%,
  `lib/_core/api.ts` 1.4% → 98.6% with 29 tests covering device headers,
  native/web auth, login/register, recovery, deletion, session bootstrap and
  OAuth ticket exchange.
- **Play preflight + 512 icon (2026-12-12).** `pnpm android:preflight` checks
  AAB/APK hashes, package, versions vs source, targetSdk 36, ABIs, exact
  signing SHA-256, review-sensitive permissions, store-image dimensions and
  optional bundletool. `pnpm store:assets` now emits the 512×512 Play icon.
- **Hook coverage sweep (2026-12-12).** 13 hooks covered by 142 new direct
  tests; every non-screen hook now has direct coverage. Statements 72.2% →
  84.4%.
- **Restore-tested backups, production smoke, dependency queue** — the nightly
  publish job imports each dump into scratch MySQL before publishing; the safe
  dependency updates and the Expo 58.1.5 set are applied on `main`.

---

## 4. Architecture in one screen

- **Mobile/web** (`app/`, `components/`, `lib/`) — AsyncStorage/IndexedDB is the
  source of truth signed out; `lib/sync.ts` syncs signed in (LWW + tombstones,
  three distinct merge rules — do not unify).
- **Server** (`server/`) — Express + tRPC v11 + Drizzle/MySQL on Railway as a
  Docker image; serves the web SPA same-origin (`server/spa.ts`). Auth routes
  are split under `server/_core/oauth-*`; `_core/` is framework-level, hands off.
- **Desktop** (`desktop/`) — Tauri + Vite + React, versioned in lockstep with
  the root. Shares `lib/`, `shared/`, storage. Expo imports are stubbed (§8).
- **Images** — `images.get` returns a content-addressed thumbnail URL;
  `/api/thumb/<id>/<w>.webp?v=<hash>` encodes once into `product_thumbnails`,
  then serves immutable with ETag/304.
- **Drops/Rates** — shared `DropGroup`/`computeLocalDropGroups`; FX formatting
  and sparkline helpers are shared by the card grid and phone list.
- **Auth** — email/password + Google/Apple OAuth; session cookie; devices bound
  per account. Provider state/tickets are single-use and device-bound.

---

## 5. Blocked on external inputs (nothing to code until these exist)

1. **Play Console account** — the longest lead. The signed AAB is ready
   (versionCode 80, `0ee2f789…`), passes preflight 12/12 including bundletool,
   targetSdk 36, arm64 + armv7. Click-path and all form answers:
   `docs/play-submission.md`; data-safety evidence:
   `docs/play-data-safety-audit.md`. Assets: `pnpm store:assets`.
   **Decided 2026-12-14:** launch on a personal account — developer name
   `SiamCreations`, legal name Panoch Stitsart displayed. Company registration
   and the organization account are deferred until traction; new personal
   accounts need closed testing with 12 testers for 14 days before production
   (run kit: `docs/closed-testing.md`).
2. **Firebase + FCM** — `google-services.json` for
   `app.siamcreations.omnishop` in the repo root, the FCM V1 service account in
   the Expo project, then `pnpm check:push`, rebuild, and the killed-app push
   drill on a physical device. The current AAB has **no** Firebase config, so
   decide whether to add FCM before the first upload (rebuild at 80 if 80 has
   never been uploaded; otherwise bump versionCode).
3. **Google/Apple OAuth** — client ids/secrets + redirect URIs; verify sign-in
   on web, iOS and Android. Apple sign-in uses the server's web OAuth flow, so
   no native entitlement is involved.
4. **`ERROR_REPORTING_DSN`** in Railway — one variable; `/api/status` flips
   `errorReporting: true`. No deploy needed.
5. **Off-site backup** — run `pnpm db:backup:pull --keep=30 --dir=<other
   machine/disk>` weekly, or supply R2/S3 credentials and wire the workflow.
   Everything today lives in the GitHub account.
6. **eBay production keys** — after Partner Network review. The eBay search
   falls back to a browser-rendered page until then.
7. **Closed-app web push over HTTPS** — needs a real browser/phone; iOS needs
   Add to Home Screen.
8. **Code-signing certs** — installers are updater-signed, not OS-signed
   (macOS notarization / Windows SmartScreen).
9. **IONOS DNS** — DKIM/SPF key rotation.
10. **App Store Connect** — runbook in `docs/ios-submission.md`; needs Apple
    Developer membership, Apple OAuth (Services ID) and an `ascAppId` for
    `eas submit`.

Two Play **review risks** are documented with justifications and fallbacks in
`docs/play-submission.md`: the `dataSync` foreground service (six-hour cap on
Android 15) and the 1×1 `SYSTEM_ALERT_WINDOW` overlay used for background
rendering. Internal testing first is the right call.

One Data safety decision remains explicit: if Play treats a user-initiated
AI/distributor request as “sharing”, mark the search/AI row as shared — do not
answer “No” unqualified. The audit document explains the distinction.

---

## 6. Open engineering items (unblocked, not urgent)

1. **Search/Discover merge** — the only open product call. Recommendation:
   keep separate. Discover is the browse + search surface; `/search` exists for
   deep links and desktop. Revisit only with tester/analytics evidence.
2. **`design.md` (root)** is the product/UI spec, refreshed 2026-12-13. Update
   it when screens change — there is no `docs/design.md`.
3. **`docs/HANDOVER.md` is only a pointer** to this file; do not keep a second
   state snapshot there. `product_thumbnails` is covered directly by
   `tests/thumbnails-db.test.ts` (row shape, replacement, purge).
4. **License is proprietary.** `LICENSE` names Panoch Stitsart as the copyright
   holder; both `package.json` files use `SEE LICENSE IN LICENSE`. If a company
   is registered later, assign the IP and update the notice.
5. **Rate limiting is single-replica by design** (`server/rate-limit.ts`,
   in-memory). Production refuses `RATE_LIMIT_REPLICAS`/`WEB_CONCURRENCY` > 1.
   Scaling requires a shared Redis store and an async limiter.
6. **Dependabot queue cleared.** Expo 58.1.5, Express 5, undici 8, cookie 2,
   react-router 8 and the safe minor/patch updates are on `main`; #36/#37 are
   closed and async-storage majors are ignored until Expo supports v3. Apply
   future updates on `main`; never merge a stale branch. `@types/node` stays 22;
   `tauri-action` v1 waits for the next desktop release.
7. **Component size debt**: `product-card.tsx` 531 lines,
   `price-alert-modal.tsx` 452, `notifications-section.tsx` 441,
   `settings.tsx` 440. Split only when touching them, not as a standalone
   refactor.

---

## 7. Local setup

```bash
# The default shell Node is 20. Use Node 22.22.2 or newer on 22.x.
export PATH=/home/pnoch/.nvm/versions/node/v22.22.2/bin:$PATH
rustup update stable            # desktop needs Rust >=1.95
pnpm install

pnpm verify                     # check + lint + check:expo + coverage + desktop + rust + Android JS
pnpm build:web && pnpm audit:layout && pnpm audit:contrast && pnpm smoke:a11y
pnpm e2e:smoke                  # shared-watchlist E2E is in CI; it needs DATABASE_URL
pnpm build:desktop && pnpm audit:desktop && pnpm e2e:desktop
pnpm budget:web
pnpm smoke:prod                 # production; add -- --strict for the warmer
pnpm android:preflight          # AAB/APK, signing, permissions, store images
BUNDLETOOL_JAR=~/bundletool.jar pnpm android:preflight -- --require-bundletool
pnpm store:assets               # Play screenshots, feature graphic, 512 icon
pnpm android:check              # a connected phone; see below
```

DB-backed tests need MySQL 8.4:

```bash
docker run -d --name psf-mysql -e MYSQL_ROOT_PASSWORD=root \
  -e MYSQL_DATABASE=psf_test -p 3308:3306 mysql:8.4
DATABASE_URL=mysql://root:root@127.0.0.1:3308/psf_test pnpm db:migrate
RUN_DB_TESTS=1 TEST_DATABASE_URL=mysql://root:root@127.0.0.1:3308/psf_test pnpm test:db
```

`.env` needs `DATABASE_URL`, `JWT_SECRET`, `EXPO_PUBLIC_API_BASE_URL`,
`EXPO_PUBLIC_EXPO_PROJECT_ID`. Never commit it.

**Android artifacts** (JDK 21 + Android SDK are installed):

```bash
./scripts/android-release.sh all        # APK + AAB; prebuild + production URLs
```

`expo prebuild` regenerates `android/`, so a second script run deletes the
artifact the first one built — run `all` once. If `:app:packageReleaseBundle`
aborts with no text, rerun `cd android && ./gradlew :app:bundleRelease`.
After any app-JS change, rebuild and re-run `pnpm android:preflight`; the AAB
on disk is otherwise stale.

**Device check on an emulator**: the ARM APK cannot run on x86. Build a
temporary x86_64 APK with production URLs:

```bash
EXPO_PUBLIC_API_BASE_URL=https://web.omnishop.siamcreations.app \
EXPO_PUBLIC_WEB_URL=https://web.omnishop.siamcreations.app \
  bash -c 'cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64'
pnpm android:check -- --serial emulator-5554 \
  --apk=android/app/build/outputs/apk/release/app-release.apk
```

Restore/rebuild the ARM APK before uploading; the AAB is untouched by that
Gradle task.

---

## 8. Gotchas that cost time (all fixed — keep them fixed)

- **Run `pnpm verify` before pushing.** Docs are tested too:
  `tests/agents-doc-drift.test.ts` checks distributor/parser/catalog counts and
  registry pointers in `design.md`, AGENTS.md and the store listing, so a
  docs-only commit can still fail.
- **Use Node 22 for every gate.** The default shell is Node 20.19.6; jsdom 31
  needs ^22.22.2 and otherwise dies with `undefined (reading 'bind')`.
  `scripts/check-node.mjs` runs on preinstall/preverify and fails fast.
- **RN style arrays must not reach the DOM in tests.** jsdom 31's strict CSS
  proxy throws `'set' on proxy: trap returned falsish for property '0'`; flatten
  with `tests/flatten-style.ts`, as react-native-web does.
- **`check:expo` follows Expo's remote compatibility list.** A patch can fail
  even a docs-only push until the listed packages are bumped. `npx expo install
  --check` names versions; bump, rebuild Android, update hashes. The current set
  is Expo 58.1.5; the Expo CLI's `pnpm add` needs `-w` at this workspace root —
  set specs directly if needed.
- **Cheerio 1.2.0 compatibility.** pnpm overrides parse5 7 with 8.1.1 and
  domutils 3 with 4.1.2. `patches/domutils@4.1.2.patch` re-exports `isTag`
  from domhandler for css-select 5 and cheerio-select 2. Keep the patch with
  the override until the selector packages support domutils 4. When upgrading,
  check all dependency paths with `pnpm why parse5 domutils`, then run
  `pnpm audit --prod` and `pnpm vitest run tests/scrapers`. CI has no audit
  exclusions.
- **Artifacts go stale after app-JS changes.** Rebuild APK/AAB and re-run
  preflight before upload; `android-latest` must match the bytes on disk.
- **`pnpm android:preflight` needs store assets.** Run `pnpm store:assets`
  first; the 512×512 icon is generated, not committed. Bundletool is skipped
  unless `BUNDLETOOL_JAR` is set (use `--require-bundletool` for upload).
- **Expo imports in the desktop graph must be aliased to stubs** (`expo-
  notifications`, `expo-secure-store` under `desktop/src/lib`, aliased in
  `desktop/vite.config.ts`); otherwise the bundler follows type-only `.js`
  shims and fails. Vite 8 honours `resolve.alias`.
- **Root and `desktop/` must pin the same React version.** A split copy sends
  desktop-hook tests down a different React instance (`useState` null).
- **Every switch needs `hitSlop`.** `tests/switch-hit-targets.test.ts` guards
  the 44 px target; the layout gate only measures buttons.
- **Web settings live in IndexedDB**, not localStorage — E2E asserts via UI.
- **Chip selection is inline-styled** in react-native-web; compare computed
  background colours.
- **Desktop toggle rows are `<label>` + hidden input** — click the label text,
  dismiss toasts first.
- **A `RouteErrorBoundary` must stay cheap to import.** It reaches
  `lib/error-navigation.ts` specifically so it does not import `expo-router`.
- **The Android migration history was missing 0023.** Production had the
  `quietHours` column but no `__drizzle_migrations` row. Repaired 2026-12-11 by
  inserting the file's SHA-256; `db:migrate` is now a no-op and 37/37 match.
  If a duplicate-column failure appears, compare every `drizzle/*.sql` hash
  with the table before touching the schema.
- **Backups: the GitHub scheduler is best effort.** Hourly at :30 from
  00:30–06:30 UTC plus every push to main; one dump per UTC day. A delayed slot
  recovers on the next. The publish job restores into scratch MySQL before
  attaching; a dump that will not import never reaches `db-backups`.
- **Keep one replica.** Rate limits are in-process and include paid-API caps;
  `RATE_LIMIT_REPLICAS`/`WEB_CONCURRENCY` > 1 fails production startup.
- **`contracts/credentials/` is gitignored and CI-guarded.** Never force-add.
- **A comment is not a guard.** If a screen claims a number or a rule, test the
  number at the boundary, not the wording.
- **The desktop E2E seed runs once per context.** `addInitScript` runs on every
  reload; the `__e2e_seeded` guard prevents the currency-persistence test from
  re-seeding the fixture.

---

## 9. Release procedure (proven)

1. Bump `package.json`, `desktop/package.json`, `app.config.ts` (+`versionCode`),
   `desktop/src-tauri/{tauri.conf.json,Cargo.toml,Cargo.lock}`,
   `docs/store-listing.md`; add a `CHANGELOG.md` entry.
2. `pnpm verify` → green. Take a fresh encrypted backup (`gh workflow run
   nightly-backup.yml -f force=true`) before a schema change.
3. Commit, `git tag vX.Y.Z`, `git push origin main --tags`.
4. Wait for **CI** (3 jobs) and **Release Desktop** (3 platforms) to finish.
5. `gh release edit vX.Y.Z --draft=false`; confirm 14 assets and 11 manifest
   platforms. Publishing before the desktop run finishes leaves `latest.json`
   briefly without macOS.
6. Android: `scripts/android-release.sh all` alone; on an AAB failure run
   `:app:bundleRelease`; run `pnpm android:preflight` (with
   `BUNDLETOOL_JAR=... -- --require-bundletool` for the upload gate); upload
   APK + AAB + SHA-256 to `android-latest` and delete the previous version's
   assets. **VersionCode 80 has not been uploaded** — keep it until the first
   Play upload, then bump.
7. Web: the deploy follows the Docker image; run `pnpm smoke:prod` (add
   `-- --strict` once the warmer has ticked).
8. Play: `docs/play-submission.md` and `docs/play-data-safety-audit.md`; iOS:
   `docs/ios-submission.md`.

---

## 10. Useful facts

- **Production:** `https://web.omnishop.siamcreations.app` · `/api/healthz` ·
  `/api/status` · `/api/thumb/<id>/<w>.webp?v=<hash>` · `POST /api/client-errors`.
- **Signing identity (preserved):** `CN=Product Stock Finder`,
  SHA-256 `3D:4B:56:42:3A:21:F0:76:12:7D:D5:A2:9F:D7:11:6F:8A:A7:F1:AE:2B:59:C0:E0:5C:91:70:C9:BA:54:9E:CC`,
  SHA-1 `4A:0C:EA:4A:7B:34:85:34:F5:32:46:E8:E2:F0:E1:F7:00:E9:3B:12`.
- **Local artifacts (2026-12-29, unpublished):**
  - AAB `0ee2f789ee3858b45e4d225f9c69b20f494b2c912dd9e2e38aca7c9548979bc4`
  - APK `52f5ac9fb0186672567ee720cd0ab45cd780dcb1a108844cf7ecdbd4507aea72`
  - versionCode 80, targetSdk 36, arm64-v8a + armeabi-v7a. Rebuilt with the
    latest app JS and Expo 58.1.5; preflight 12/12. The previous x86_64
    build passed the device check on Android 15 and 16. An accelerated Android 15
    dataSync timeout stopped the service while the app process stayed alive.
- **Backups:** release tag `db-backups` (prerelease, 7 assets); newest
  `omnishop-20261226-022852.sql.gz.enc` (restored 25 tables, users=1,
  price_cache=496); artifacts expire in 30 days, release assets do not.
- **Database:** `railway`, 37 migrations applied, 25 tables.
- **`gh`** is authenticated as `pnoch`; use `--repo pnoch/omnishop`.
- **Local Node:** 22.22.2 is installed at
  `/home/pnoch/.nvm/versions/node/v22.22.2/bin`; default shell Node is 20.
- **Current code HEAD:** see `git log -1 --oneline` on `main`; CI is checked
  after each push.
