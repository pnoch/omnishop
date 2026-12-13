# Handover — OmniShop (continue in a new session)

**Written:** 2026-12-12 · **Version:** `5.32.69` · **Android:** versionCode 80
**Repo:** `/home/pnoch/Development/omnishop` · `main` @ `41f6e9d1` + this
handover commit (the only change after it), clean tree
**CI:** green on `41f6e9d1` (check · docker · rust)

Read this first, then `AGENTS.md` (canonical rules) and `CHANGELOG.md`
(release history). If they disagree, `AGENTS.md` wins.

---

## 0. The sixty-second version

- Expo/React Native app + Express/tRPC/Drizzle/MySQL server + Tauri desktop
  companion. Local-first when signed out; syncs when signed in.
- **4,630 tests** (635 files, 113 DB-gated skips); coverage 84.4/76.6/84.1/86.9
  against gates 70/66/71.5/71.
- **Before every push: `pnpm verify`.** See §8 for why. CI adds the browser and
  Expo gates.
- **The only real blocker is credentials.** Play Console, Firebase/FCM, Google
  and Apple OAuth, `ERROR_REPORTING_DSN`, and an off-site backup target.
- **The December Dependabot queue is cleared** (2026-12-11). The rule stands
  for any future branch: never merge one whose lockfile predates the security
  pins; apply the change on `main` and let CI prove it (§6).
- **Do not unify the three listing-merge rules.** They look alike and are not
  (`AGENTS.md`).

---

## 1. Where things stand

| Check | Result |
| --- | --- |
| `pnpm check` / `pnpm check:desktop` | 0 TypeScript errors |
| `pnpm lint` | 0 warnings (build fails on warnings) |
| `pnpm test` | 635 files, **4,630 passed**, 113 skipped (DB-gated) |
| `pnpm test:db` | 22 files / 116 tests (needs MySQL, §7) |
| `pnpm --dir desktop test` | 84 files, 380 tests |
| `pnpm test:rust` | desktop Tauri tests pass |
| Coverage | 84.4% stmts / 76.6% branch / 84.1% func / 86.9% lines (gates 70/66/71.5/71) |
| Expo gate | `pnpm check:expo` clean (native module versions match SDK 58) |
| Browser gates | layout 28 routes × 4 widths · contrast 7 × 2 · desktop audit · desktop E2E 9 steps · smoke · E2E 8 steps · shared-watchlist E2E · bundle budget 610/700 KB |
| Production | `/api/healthz` 200 `db: ok` · warmer `lastOk: true`, 50–65 s ticks · `pnpm smoke:prod` 6/6 · `errorReporting: false` |
| Database | **37 migrations applied** (37 files; see §8), 25 tables |
| Releases | app + desktop **v5.32.69**; desktop 14 assets; `android-latest` versionCode 80 |
| Backups | newest `omnishop-20261211-145716.sql.gz.enc` (25 tables, 0.31 MB); rolling release holds 7; a separate publish job restores every dump into a scratch MySQL before attaching it |

---

## 2. Start here — pick one

**A. Credentials arrived** (the only path to launch) → §5, in the order listed.
The Play Console account has the longest lead time; start it first.

**B. You want to improve code** → §6. The Dependabot queue is cleared
(2026-12-11); what remains is judgement calls, docs and documented debt.

**C. Something is broken** → §8 lists every failure mode that cost time here,
with its fix.

---

## 3. What was built recently (most recent first)

- **Play data-safety audit (2026-12-13).** `docs/play-data-safety-audit.md`
  inventories every stored/transmitted data type against the Data safety form.
  Fixed disclosures for account IDs, search queries, AI keys/prompts,
  marketplace cookies, imported files, crash-report routing and backups that
  outlive deletion; `app/privacy.tsx` and the Play answers are updated.
- **Production smoke alerting (2026-12-13).** The six-hour Production smoke
  workflow now opens one GitHub issue on failure, comments on it for repeat
  failures, and closes it on recovery. No more relying on someone noticing a
  red Actions run.
- **Android rebuilt for the UI changes (2026-12-13).** The Drops/Rates work
  landed after the previous AAB, so APK/AAB were rebuilt at versionCode 80:
  preflight 12/12 (including bundletool), signing identity preserved, and the
  x86_64 device check passed on Android 14. `android-latest` and §10 hold the
  new hashes.
- **Rates compact list (2026-12-13).** Phones (<600 px) now show one compact
  row per currency — code, per-USD rate, change and sparkline — while tablet
  and desktop keep the 12-currency grid. Formatting/sparkline helpers are
  shared with the card; list/grid tests, web layout/contrast and the desktop
  E2E pass.
- **Movers grouped by product (2026-12-13).** Drops now groups per-distributor
  rows into one row per product: best distributor/drop, `N distributors`, and
  grouped share text. `computeLocalDropGroups` limits products (not rows) and
  the mobile Drops screen, Home leaderboard and desktop page/leaderboard all
  use the shared `DropGroup` model. Browser layout/contrast, desktop audit and
  the 9-step desktop E2E pass.
- **Desktop E2E (2026-12-12).** `pnpm e2e:desktop` drives the built desktop
  bundle in Chromium: sidebar navigation, seeded watchlist → product detail,
  alerts, Plan order, Sourcing, a persisted currency change, the search modal
  and Rates/Drops. 9/9 steps pass; CI runs it after `audit:desktop`.
- **OAuth split complete (2026-12-12).** `server/_core/oauth.ts` is a 13-line
  registrar (was 1,141). Email auth routes live in `oauth-email-routes.ts`
  (481 lines), provider routes in `oauth-provider-routes.ts` (468), shared
  rate-limit/response helpers in `oauth-common.ts` (63), and signed state /
  single-use tickets in `oauth-state.ts` / `oauth-tickets.ts`. All 39 OAuth
  tests pass and the source-scanning guards read the new modules.
- **Auth data layer coverage (2026-12-12).** `hooks/auth-api.ts` moved from
  23.2% to 92.0% with 18 tests: device headers, web/native user fetch,
  login/register with native token persistence, forgot/reset/change password,
  deletion with local wipe and resend. The auth path is now covered end to end.
- **Core API client coverage (2026-12-12).** `lib/_core/api.ts` moved from
  1.4% to 98.6% with 11 tests: native bearer vs web cookie auth, header merges,
  URL joining, JSON/text/error mapping, `getMe`, logout, web session bootstrap
  and OAuth ticket exchange.
- **Play preflight (2026-12-12).** `pnpm android:preflight` checks AAB/APK
  hashes, package, `versionName` vs `package.json`, `versionCode` vs
  `app.config.ts`, targetSdk 36, both ABIs, the preserved signing SHA-256, the
  review-sensitive permissions, store-image dimensions and (when
  `BUNDLETOOL_JAR` is set) bundletool validate/build-apks. `pnpm store:assets`
  now also emits the 512×512 Play icon.
- **Hook coverage sweep complete (2026-12-12).** Final batch:
  `use-watchlist-remove` (94.1%), `use-app-sync` (86.2%) and
  `use-product-detail-data` (90.0%) — 25 direct tests for removal/undo and
  notification restore, sync setup/foreground retry/revoked handlers, and
  local-first detail loading with alternatives. Every non-screen hook now has
  direct coverage (the four screen-composition hooks are excluded in
  `vitest.config.ts`). Overall 72.2/68.0/72.9/73.6 → 83.1/75.5/83.3/85.4
  across 13 hook suites.
- **Hook coverage, batch five (2026-12-12).** `use-auth` (97.7%) and
  `use-drops-data` (91.9%) now have 22 direct tests: shared-store auth,
  cached-native boot, in-flight fetch dedup, TTL refresh, login/register,
  recovery wrappers and resilient logout; drops focus loading, local/global
  tabs, cache reuse, auth gating, navigation and share outcomes. Coverage
  79.9/74.0/79.4/82.1 → 81.4/74.8/81.3/83.6.
- **Hook coverage, batch four (2026-12-12).** `use-product-reminders` (79.4%)
  and `use-account-section` (92.9%) now have 24 direct tests: any/distributor
  watch scopes, permission-denied saves, removed-notification cleanup and
  dated reminders with replaced-notification cancellation; provider discovery,
  resend, password validation/change, deletion guards/success and native OAuth.
  Coverage 78.4/72.9/78.2/80.3 → 79.9/74.0/79.4/82.1.
- **Hook coverage, batch three (2026-12-12).** `use-connected-marketplaces`
  (90.8%) and `use-login-modal` (90.5%) now have 25 direct tests: marketplace
  plan resolution (listing/search/navigation), verification success,
  unavailable, network and missing-context paths, listing readers and
  disconnect outcomes; provider discovery, validation, login/register,
  forgot-password API/callback and OAuth native cancel/success. Coverage
  76.7/71.8/76.7/78.5 → 78.4/72.9/78.2/80.3.
- **Hook coverage, batch two (2026-12-12).** `use-product-alerts` (85.1%) and
  `use-watchlist-filters` (98.1%) now have 22 direct tests: percentage
  baselines/presets, best-offer and duplicate/unsaved/error alerts; settings
  hydration, live price range, persistence, tag counts, acquired filtering,
  grouped sections and clear-all. Coverage 74.8/70.0/75.2/76.5 →
  76.7/71.8/76.7/78.5.
- **Expo 58.1.3 patch set (2026-12-12).** `check:expo` flagged
  `expo@58.1.3`, `expo-file-system@58.0.18` and `expo-router@58.1.0`; the three
  specs were updated directly (the Expo CLI's `pnpm add` needs `-w` at this
  workspace root). Full verify, web layout/contrast, Android rebuild,
  `bundletool validate`/`build-apks` and the API 34 device check pass. New
  artifacts are on `android-latest` and hashed in §10.
- **Direct hook coverage (2026-12-12).** `use-compare-screen` (80.1%) and
  `use-alerts-data` (85.7%) were at 0% because screen tests mocked them. 24
  direct tests now cover series selection and the 5-series cap, trends,
  cross-alerts, CSV export and sharing; alerts load/error, toggle, delete,
  snooze, edit, re-arm, reschedule success/failure and subscription cleanup.
  Overall coverage 72.2/68.0/72.9/73.6 → 74.8/70.0/75.2/76.5.
- **Production smoke is one command (2026-12-12).** `pnpm smoke:prod` checks
  healthz, the DB-backed status, the superjson tRPC path, the Expo shell,
  client-error intake and thumbnail validation; `-- --strict` also requires a
  completed warmer tick. It has a local mock-server test (healthy, cold,
  failing, JSON) and ran 6/6 against production. A scheduled
  `Production smoke` workflow runs the same checks every six hours and can be
  dispatched manually.
- **Backups are restore-tested (2026-12-11).** `pnpm db:restore` now accepts
  `.sql.gz.enc` directly and decrypts on the fly; a separate publish job in
  the nightly workflow imports every new dump into a scratch MySQL and only
  attaches it to the release if the import yields 20+ tables and readable
  `users`/`price_cache` counts. A local drill restored 25 tables, 1 user and
  1 price; the production publish job restored 25 tables, users=1,
  price_cache=496. A wrong passphrase exits with `bad decrypt` and writes
  nothing.
- **Dependency queue cleared (2026-12-11).** Seven Dependabot PRs resolved on
  `main` one at a time: the JS-only half of #28 (navigation, tRPC 11.36.8,
  react-query, impit, jose, mysql2, prettier), superjson 2, dotenv 18,
  jsdom 31, tailwind-merge 3, setup-node 7.2.0, and desktop TypeScript 6.
  React and the seven Expo-native packages stay on the SDK 58 list until Expo
  publishes matching versions; `tauri-action` v1 waits for the next desktop
  release. jsdom 31 exposed RN style arrays in five DOM mocks — fixed with
  `tests/flatten-style.ts`. Tailwind-merge 3 also ran the layout, contrast and
  desktop audits. AAB/APK rebuilt and device-checked on Android 14.
- **`pnpm android:check` — one-command device pass.** Installs the release APK,
  dismisses onboarding and the notification prompt, grants the overlay with
  `appops`, enables Background refresh and verifies the foreground service and
  channel. Tested on an API 34 emulator; the ARM APK cannot run on an x86
  emulator, so pass `--apk=` an x86_64 build there (§7). Parser tests: 4.
- **App-wide UX pass** from a screen review: watchlist leads with the **basket
  value** and shows the all-offers sum secondarily; “Watch for restock” is
  hidden when in stock; Sourcing/Plan order deep-link to **Ship to** (split out
  of Display); Available Now has a Connect action; tablet web content is centred
  at 720 px; the primary Check label survives 320 px; switches have a 44 px hit
  area (source-guarded); the 10 px floor is 11 px; Alerts/Stats/Drops/Rates/
  Discover copy and hierarchy simplified.
- **Android foreground service survives a rejected start.** Android 12+
  background starts and Android 15's six-hour dataSync cap both throw from
  `startForeground`; it is caught, logged, stopped, and `START_NOT_STICKY`
  instead of killing the process. Play's declaration text is in
  `docs/play-submission.md`.
- **Desktop parity**: Plan order, Sourcing (buy/sell margins, inline editing),
  marketplace manual prices, and the landed-cost preferences all exist on
  desktop. Shared logic lives in `lib/build-order.ts`, `lib/reseller.ts` and
  `lib/destination.ts` so mobile and desktop cannot drift.
- **Submission runbooks**: `docs/play-submission.md` and `docs/ios-submission.md`
  — app records, data-safety/App Privacy answers, deletion URLs, content
  ratings, review notes, FGS/overlay justifications, bundletool checks and the
  device drill.
- **Dependency batch**: concurrently 10, web-push 4 (ESM-only — named imports
  are mandatory), all nine CI action pins, Vite 8 + plugin-react 6 (desktop
  entry 250 → 154 kB), the Rust majors (`scraper` 0.29, `playwright-rs` 0.21,
  `reqwest` 0.13), `css-what` 8.1.0 (tested with cheerio + Metro), and
  react-native 0.88.2. `check:expo` now gates the Expo native set.
- **Account deletion** now clears `push_delivery_log`; the privacy policy and
  Play data-safety answers declare crash diagnostics, retention and the public
  deletion URL.
- **Backups** also land on a rolling `db-backups` release (no expiry, newest
  seven), and `pnpm db:backup:pull` mirrors them to another machine with digest
  verification.
- Recent releases: v5.32.69 dependabot split/Express-5 params · v5.32.68 route
  boundary guard · v5.32.67 client crash reporting · v5.32.66 percentage-alert
  E2E · v5.32.65 encrypted backups/reporter · v5.32.64 desktop drop rule.
  Design records: `docs/superpowers/specs/`; notes: `CHANGELOG.md`.

---

## 4. Architecture in one screen

- **Mobile/web** (`app/`, `components/`, `lib/`) — AsyncStorage/IndexedDB is the
  source of truth signed out; `lib/sync.ts` syncs signed in (LWW + tombstones,
  three distinct merge rules — do not unify).
- **Server** (`server/`) — Express + tRPC v11 + Drizzle/MySQL on Railway as a
  Docker image; serves the web SPA same-origin (`server/spa.ts`).
- **Desktop** (`desktop/`) — Tauri + Vite + React, versioned in lockstep with
  the root. Shares `lib/`, `shared/`, storage. Expo imports are stubbed (§8).
- **Images** — `images.get` returns a content-addressed thumbnail URL;
  `/api/thumb/<id>/<w>.webp?v=<hash>` encodes once into `product_thumbnails`,
  then serves immutable with ETag/304.
- **Auth** — email/password + Google/Apple OAuth; session cookie; devices bound
  per account. `server/_core/` is framework-level: hands off.

---

## 5. Blocked on external inputs (nothing to code until these exist)

1. **Play Console account** — the longest lead. The signed AAB is ready
   (versionCode 80, `0e9b0fb3…`), passes `bundletool validate` and
   `build-apks`, targetSdk 36, arm64 + armv7. Click-path and all form answers:
   `docs/play-submission.md`. Assets: `pnpm store:assets`.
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

---

## 6. Open engineering items (unblocked, not urgent)

1. **Dependabot queue — cleared 2026-12-11.** #28's JS-only half, superjson
   2, dotenv 18, jsdom 31, tailwind-merge 3, setup-node 7.2.0 and desktop
   TypeScript 6 are on `main`, each verified with `pnpm verify` (tailwind-merge
   also with the layout, contrast and desktop audits). Held: React and the
   seven Expo-native packages until Expo lists matching versions, and
   `tauri-action` v1 until the next desktop release. Any future Dependabot
   change: apply it on `main`, never merge a branch whose lockfile predates the
   security pins, and do not let one revert `css-what`, `web-push`, or the
   Expo/React pins. `@types/node` stays 22 (runtime is Node 22).
2. **Judgement call from the UX review, not a defect**: merging Search and
   Discover into one browse/add surface.
3. **`design.md` (root)** is the product/UI spec; refreshed 2026-12-11. Update
   it when screens change — there is no `docs/design.md`.
4. **`docs/HANDOVER.md` is only a pointer** to the root handover; do not keep a
   second state snapshot there. `product_thumbnails` is covered directly by
   `tests/thumbnails-db.test.ts` (row shape, replacement, purge).
5. **No `LICENSE` file / `license` field.** Decide before making the repo
   public; a private commercial app is all-rights-reserved by default.
6. **Rate limiting is single-replica by design** (`server/rate-limit.ts`,
   in-memory). Production startup now refuses `RATE_LIMIT_REPLICAS` or
   `WEB_CONCURRENCY` > 1, because each replica would loosen every limit
   (including paid-API caps). Scaling requires a shared store (Redis) and an
   async limiter; until then keep one replica.

---

## 7. Local setup

```bash
# The default shell Node is 20; this repo needs >=22.13.
export PATH=/home/pnoch/.nvm/versions/node/v22.22.2/bin:$PATH
rustup update stable            # desktop needs Rust >=1.95
pnpm install

pnpm verify                     # check + lint + check:expo + coverage + desktop + rust + Android JS
pnpm build:web && pnpm audit:layout && pnpm audit:contrast
pnpm e2e:smoke                  # shared-watchlist E2E is in CI; it needs DATABASE_URL
pnpm build:desktop && pnpm audit:desktop && pnpm e2e:desktop
pnpm budget:web
pnpm smoke:prod                 # production; add -- --strict for the warmer
pnpm android:preflight          # AAB/APK, signing, permissions, store images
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

- **Run `pnpm verify` before pushing.** A new test file once introduced an
  unused variable that `lint` caught only after the push. Docs are tested too:
  `tests/agents-doc-drift.test.ts` checks the distributor/parser/catalog counts
  and registry pointers in `design.md`, AGENTS.md and the store listing, so a
  docs-only commit can still fail the suite.
- **Use Node 22 for every gate.** The default shell is Node 20.19.6, but the
  repo needs >=22.13 and jsdom 31 needs ^22.22.2 — on Node 20 its worker dies
  with `Cannot read properties of undefined (reading 'bind')` because
  `zlib.createZstdDecompress` does not exist. Export
  `/home/pnoch/.nvm/versions/node/v22.22.2/bin` first; a green run on Node 20
  proves nothing about CI or production. `scripts/check-node.mjs` now runs on
  preinstall and preverify, so `pnpm install` and `pnpm verify` fail fast with
  the required version instead of a jsdom stack trace.
- **RN style arrays must not reach the DOM in tests.** jsdom 31's strict CSS
  proxy throws `'set' on proxy: trap returned falsish for property '0'` when a
  `react-native` mock passes `style={[a, b]}` straight to a div. Flatten with
  `tests/flatten-style.ts`, exactly as react-native-web does.
- **`check:expo` follows Expo's remote compatibility list.** When Expo ships a
  patch, even a docs-only push fails until the listed packages are bumped. That
  is the gate working. `npx expo install --check` names versions; bump, rebuild
  Android, update the artifact hashes. This happened three times in December.
- **Expo imports in the desktop graph must be aliased to stubs** (`expo-
  notifications`, `expo-secure-store` under `desktop/src/lib`, aliased in
  `desktop/vite.config.ts`). Otherwise the bundler follows `expo` into
  `expo-modules-core`'s type-only `.js` shims and fails with "No matching
  export". Vite 8's optimizer honours `resolve.alias`; the Vite 6 esbuild mirror
  was removed.
- **Root and `desktop/` must pin the same React version.** A split copy sends
  desktop-hook tests down a different React instance and fails with
  `Cannot read properties of null (reading 'useState')`.
- **Every switch needs `hitSlop`.** The layout gate measures buttons, not
  switches; `tests/switch-hit-targets.test.ts` is the guard.
- **Web settings live in IndexedDB**, not localStorage — E2E asserts via the UI.
- **Chip selection is inline-styled** in react-native-web (no class, no
  `aria-checked`); compare computed background colours.
- **Desktop toggle rows are `<label>` + hidden input** — click the label text,
  dismiss toasts first.
- **A `RouteErrorBoundary` must stay cheap to import.** It reaches
  `lib/error-navigation.ts` specifically so it does not import `expo-router`.
- **The Android migration history was missing 0023.** Production had the
  `quietHours` column but no `__drizzle_migrations` row, so the next
  `db:migrate` would have tried to add the column again and failed. Repaired
  2026-12-11 by inserting the file's SHA-256; `db:migrate` is now a no-op and
  37/37 files match. If you ever see a duplicate-column failure, compare the
  SHA-256 of every `drizzle/*.sql` with `__drizzle_migrations` before touching
  the schema.
- **Backups: the GitHub scheduler is best effort.** The job runs hourly at :30
  from 00:30–06:30 UTC *and on every push to main*, taking one dump per UTC
  day. Do not expect a fixed 02:30 dump; a delayed slot recovers on the next.
- **`contracts/credentials/` is gitignored and CI-guarded.** Never force-add.
- **A comment is not a guard.** The watchlist card's own comment admitted the
  value was not the basket; the screen still led with it. If a screen claims a
  number or a rule, test that number at the boundary, not the wording.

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
   assets.
7. Web: the deploy follows the Docker image; run `pnpm smoke:prod` (add
   `-- --strict` once the warmer has ticked). It checks healthz, status,
   the tRPC/superjson path, the SPA shell, client-error intake and thumbnail
   validation.
8. Play: `docs/play-submission.md`; iOS: `docs/ios-submission.md`.

---

## 10. Useful facts

- **Production:** `https://web.omnishop.siamcreations.app` · `/api/healthz` ·
  `/api/status` · `/api/thumb/<id>/<w>.webp?v=<hash>` · `POST /api/client-errors`.
- **Signing identity (preserved):** `CN=Product Stock Finder`,
  SHA-256 `3D:4B:56:42:3A:21:F0:76:12:7D:D5:A2:9F:D7:11:6F:8A:A7:F1:AE:2B:59:C0:E0:5C:91:70:C9:BA:54:9E:CC`,
  SHA-1 `4A:0C:EA:4A:7B:34:85:34:F5:32:46:E8:E2:F0:E1:F7:00:E9:3B:12`.
- **Current artifacts (2026-12-13):**
  - AAB `dd6f0ed892a56e6c53362c617f8478fa5e9e888d4edfb937fd4e28b968bb15e2`
  - APK `bc91b1d15160f3305faf7d85fa36d70414160f89b174177c7222c6ae67040ffc`
  - versionCode 80, targetSdk 36, arm64-v8a + armeabi-v7a. Rebuilt after the
    grouped Drops and responsive Rates UI changes; preflight 12/12 and the
    x86_64 build passed the device check on Android 14.
- **Backups:** release tag `db-backups` (prerelease, 7 assets);
  newest `omnishop-20261211-145716.sql.gz.enc`; artifacts expire in 30 days,
  release assets do not.
- **Database:** `railway`, 37 migrations applied, 25 tables.
- **`gh`** is authenticated as `pnoch`; use `--repo pnoch/omnishop`.
- **Local Node:** 22.22.2 is installed at
  `/home/pnoch/.nvm/versions/node/v22.22.2/bin`; default shell Node is 20.
