# Handover — continue in a new session

**Written:** 2026-11-29 · **Version:** `5.32.69` · **Android:** versionCode 80
**Repo:** `/home/pnoch/Development/omnishop` · branch `main`, clean tree
**Last commit:** `1ba15ad8 chore: split dependabot groups and harden route params`

Read this top to bottom, then `AGENTS.md` (canonical conventions) and
`CHANGELOG.md` (release history). This file is the state snapshot; `AGENTS.md`
is the rules.

---

## 1. Where things stand

| Check | Result |
| --- | --- |
| `pnpm check` / `pnpm check:desktop` | 0 TypeScript errors |
| `pnpm lint` | 0 warnings (build fails on warnings) |
| `pnpm test` | 616 files, **4,435 passed**, 113 skipped (DB-gated) |
| `pnpm test:db` | 22 files / 116 tests (needs MySQL, see §7) |
| `pnpm --dir desktop test` | 84 files, 380 tests |
| `pnpm test:rust` | desktop Tauri tests pass |
| Coverage | 72.2% stmts / 68.0% branch / 72.9% func / 73.6% lines (gates 70/66/71.5/71) |
| Browser gates | layout 28 routes × 4 widths · contrast 7 × 2 · desktop audit · E2E 8 steps · shared-watchlist E2E · bundle budget |
| Production | `/api/healthz` 200 `db: ok` · `/api/status` warmer `lastOk: true`, ~60 s ticks |
| Database | 36 migrations applied, 25 tables |
| Releases | app + desktop **v5.32.69**; desktop 14 assets; `android-latest` has versionCode 80 APK+AAB |

**One command before every push: `pnpm verify`** (check + lint + test +
check:desktop + desktop test + cargo test + build:android-js). See §8 for why.

---

## 2. What was built recently (most recent first)

- **ops (unreleased)** — `pnpm android:check` is the one-command device pass:
  installs the release APK, dismisses onboarding and the notification prompt,
  grants the overlay with `appops`, enables Background refresh, and verifies the
  foreground service and notification channel. Tested on an API 34 emulator
  (point `--apk` at an x86_64 build there; the ARM APK cannot run on x86).
- **ops (unreleased)** — app-wide UX pass from a screen review: the watchlist
  leads with the basket value (cheapest orderable price per product) and shows
  the all-offers sum secondarily; "Watch for restock" is hidden when a product
  is in stock; Sourcing/Plan order deep-link to the Ship to section (split out
  of Display, and the section nav scrolls the selected chip into view); Available
  Now has a Connect action; tablet web content is centred at 720px; the primary
  Check label survives 320px; every switch has a 44px hit area (source-guarded);
  the 10px functional floor is 11px; Alerts, Stats, Drops, Rates, Discover and
  the tab/Sourcing copy were simplified.

- **ops (unreleased)** — the Android `dataSync` foreground service now survives
  a rejected start (Android 12+ background restriction, Android 15 six-hour
  dataSync cap): caught, logged, stopped, `START_NOT_STICKY` instead of a crash.
  Play's foreground-service declaration text is in `docs/play-submission.md`.
- **ops (unreleased)** — the desktop UI gate now covers Plan order, Sourcing and
  the marketplace panel; adding them caught a 2.05:1 dark-mode link (fixed). The
  four landed-cost pages share `resolveDestination`/`landedCostOptions` instead
  of hand-rolling the settings mapping.
- **ops (unreleased)** — desktop landed-cost preferences: Settings gained a
  ship-to country (with a region fallback) and the tax-exempt /
  import-estimate toggles, so Plan order and Sourcing can be configured on
  desktop instead of sending the user to a control that did not exist.
- **ops (unreleased)** — desktop parity for synced marketplace products: the
  product page shows the eBay/Facebook listing (variant, seller, manual price,
  monitoring status) and can update the manual price, which previously required
  the mobile app. Session connections and on-device checks remain mobile-only
  and the panel says so instead of offering dead actions.
- **ops (unreleased)** — desktop Sourcing parity: buy/sell margins per watchlist
  part with landed costs, inline quantity and sell-price editing persisted
  through the shared storage API. The spread formatter moved into
  `lib/reseller.ts` (`describeSourcingSpread`) so both surfaces match. Building
  it surfaced a mobile bug: the edit sheet labelled the field in the destination
  currency but fed it the raw stored price, so a currency switch reinterpreted
  the number; it now receives the converted value.
- **ops (unreleased)** — desktop "Plan order" parity: the watchlist is grouped
  into the cheapest single-store vs split order with landed costs, using the
  same `computeBuildOrder` as mobile. The verdict line moved into
  `lib/build-order.ts` (`describeBuildOrder`) so both surfaces phrase it
  identically.
- **ops (unreleased)** — App Store Connect runbook (`docs/ios-submission.md`)
  with Apple's App Privacy buckets and review notes. Apple sign-in goes through
  the server's web OAuth flow, so no native entitlement is involved.
- **ops (unreleased)** — Play submission runbook (`docs/play-submission.md`);
  Push diagnostics can now test a **specific** device (ownership-checked), so
  the killed-app drill can be driven from the web, and the release script warns
  loudly when `google-services.json` is missing instead of shipping quietly
  without push.
- **ops (unreleased)** — dependency batch: `concurrently` 10, `web-push` 4
  (ESM-only, so named imports are mandatory — the old default import would crash
  the ESM server at startup), all nine CI action pins, the 65-package
  minor/patch group, and the Rust majors (`scraper` 0.29, `playwright-rs` 0.21,
  `reqwest` 0.13, plus the cargo group). The group merge left 15 Expo packages
  outside the SDK's native set and split React across workspaces; both are fixed
  and `pnpm check:expo` now gates it in CI and `verify`. Vite 8 + plugin-react 6
  landed once the desktop Expo stub removed the rolldown blocker (desktop entry
  drops 250 -> 154 kB). Only `@types/node` 26 remains deferred.
- **ops (unreleased)** — account deletion now also clears `push_delivery_log`
  (device-keyed, no FK, so it survived the account); privacy policy and Play
  data-safety answers declare crash diagnostics, retention, and the public
  deletion URL.
- **ops (unreleased)** — nightly dumps also land on a rolling `db-backups`
  release (assets do not expire, newest seven kept) and `pnpm db:backup:pull`
  mirrors them onto another machine, verified against GitHub's SHA-256, with an
  optional decrypt-and-count check. Confirmed against production.
- **v5.32.69** — Dependabot groups split to minor+patch (majors now individual
  PRs); route params coerced for Express 5 types.
- **v5.32.68** — guard test: every route must export `RouteErrorBoundary`.
- **v5.32.67** — client crashes reported via `POST /api/client-errors`; every
  route crash-contained (was 5 of 28).
- **v5.32.66** — E2E covers percentage alerts + watchlist drop rule.
- **v5.32.65** — nightly encrypted backups; `ERROR_REPORTING_DSN` reporter.
- **v5.32.64** — watchlist drop rule on desktop (parity with mobile).
- **v5.32.63** — chart series distinguished by dash, not colour only.
- **v5.32.60–62** — Settings section index; distributor analysis card; health
  chip casing; rates range picker hidden without history.
- **v5.32.57–59** — UI/UX pass: watchlist card density, search facets collapse,
  digest row, compare chips, alerts header, 2×2 summary on narrow phones.
- **v5.32.48–56** — thumbnail pipeline (content-addressed `/api/thumb`),
  `/api/status`, percentage-drop alerts, watchlist drop rule (mobile).

Design records live in `docs/superpowers/specs/`; release notes in
`CHANGELOG.md`.

---

## 3. Architecture in one screen

- **Expo/React Native app** (`app/`, `components/`, `lib/`) — local-first:
  AsyncStorage/IndexedDB is the source of truth when signed out; `lib/sync.ts`
  syncs when signed in (LWW + tombstones, **three distinct merge rules — do not
  unify them**, see AGENTS.md).
- **Server** (`server/`) — Express + tRPC v11 + Drizzle/MySQL. Deployed on
  Railway as a Docker image; serves the web SPA same-origin (`server/spa.ts`).
- **Desktop** (`desktop/`) — Tauri + Vite + React; versioned in lockstep with
  the root `package.json`. Shares `lib/`, `shared/`, and the storage layer.
- **Images** — `images.get` returns a content-addressed thumbnail URL;
  `/api/thumb/<id>/<w>.webp?v=<hash>` encodes once into `product_thumbnails`,
  then serves immutable with ETag/304.

---

## 4. Start here — pick one

**A. If credentials arrived** (the only path to launch): §5 first item.

**B. If you want to keep improving code**, the open items in §6, in my order.

**C. If something is broken**, §8 lists the failure modes I already hit, with
the fix for each.

---

## 5. Blocked on external inputs (nothing to code until these exist)

1. **Push notifications** — GMS-free build today, so only local notifications
   work. Needs: Firebase Android app for `app.siamcreations.omnishop` →
   `google-services.json` in the repo root; FCM V1 service account uploaded to
   the Expo project; `EXPO_PUBLIC_EXPO_PROJECT_ID` already set; then
   `scripts/check-push-setup.sh`, rebuild, and verify a push **with the app
   killed** on a physical device.
2. **Play Console** — signed AAB is ready (versionCode 80). Listing copy,
   data-safety answers (crash diagnostics and the deletion URL included) and the
   asset generator are in `docs/store-listing.md`; the click-path is
   `docs/play-submission.md`; screenshots + feature graphic come from
   `pnpm store:assets`.
3. **Google/Apple OAuth** — client ids/secrets + redirect URIs; then verify
   sign-in on web, iOS, Android.
4. **eBay production keys** — after Partner Network review.
5. **Closed-app web push over HTTPS** — needs a real browser/phone; iOS requires
   Add to Home Screen.
6. **Code-signing certs** — installers are updater-signed, not OS-signed
   (macOS notarization / Windows SmartScreen).
7. **IONOS DNS** — DKIM/SPF key rotation.
8. **App Store Connect** — runbook in `docs/ios-submission.md`. Needs Apple
   Developer membership, Apple OAuth credentials (Services ID, not a native
   entitlement), and an `ascAppId` for `eas submit`. Screenshots for 6.7" and
   iPad 12.9" are already in `store-assets/`.
9. **Desktop parity** — Plan order, Sourcing, marketplace manual prices and the
   landed-cost preferences they need are in. Remaining mobile-only by design: Connected marketplaces (session-assist
   webview), the in-app privacy page (desktop links to the canonical web page)
   and the email-verification route (verification emails open the web app). None
   block shipping.

---

## 6. Open engineering items (unblocked, not urgent)

1. **Backups are live and verified** — the job checks hourly at :30 from 00:30
   to 06:30 UTC and on every push to `main`, takes one dump per UTC day (later
   slots retry a missed one),
   and keeps a 30-day artifact plus a rolling `db-backups` release (assets do
   not expire, newest seven kept). Both copies were confirmed against production,
   and the artifact holds only ciphertext. Still yours:
   - keep `BACKUP_PASSPHRASE` in a password manager — without it the dumps are
     unrecoverable, and there is no reset;
   - run `pnpm db:backup:pull` weekly on a **different machine or disk**. A
     release asset still lives in the same GitHub account, so it is not
     off-site by itself (`docs/releasing.md` → Backups);
   - set `ERROR_REPORTING_DSN` (Sentry-compatible) in Railway; `/api/status`
     flips to `errorReporting: true`.
2. **Rate limiting is per-process** (`server/rate-limit.ts`, an in-memory Map).
   Correct for one Railway instance; running two replicas doubles every limit,
   including the caps that protect paid API keys. Now documented at the source
   so the scaling decision is visible where it matters.
3. **`server/_core/oauth.ts` is 1,141 lines** — the largest file, and auth. Split
   only with a clear reason.
4. **`docs/design.md`** still describes the September app.
5. **`product_thumbnails`** is covered indirectly (`tests/thumbnails-db.test.ts`
   exercises the store through the API, not the row shape directly).
6. **No desktop E2E** — Playwright covers mobile-web only; desktop has unit
   tests plus `pnpm audit:desktop` (layout/contrast at 3 widths).
7. **No `LICENSE` file** and no `license` field in `package.json`. Decide before
   the repo is shared publicly.
8. **Dependabot** — the Dec 2026 queue is cleared except two deliberate holds:
   - **`@types/node` 26** — held at 22 deliberately; types newer than the Node
     version in CI/release let `tsc` accept APIs that do not exist at runtime.
   - **tauri-action 1.0** — bump with the next desktop release so that run is
     the proof.

---

## 7. Local setup

```bash
rustup update stable               # desktop needs Rust >= 1.95 (local box had 1.92)
pnpm install                       # Node >= 22.13 (local box runs 20 → engine warning, still works)
pnpm verify                        # the full gate
pnpm build:web && pnpm audit:layout && pnpm audit:contrast && pnpm e2e:smoke
pnpm build:desktop && pnpm audit:desktop
pnpm budget:web
pnpm check:push                    # after adding google-services.json
```

DB-backed tests need MySQL 8.4:

```bash
docker run -d --name psf-mysql -e MYSQL_ROOT_PASSWORD=root \
  -e MYSQL_DATABASE=psf_test -p 3308:3306 mysql:8.4
DATABASE_URL=mysql://root:root@127.0.0.1:3308/psf_test pnpm db:migrate
RUN_DB_TESTS=1 TEST_DATABASE_URL=mysql://root:root@127.0.0.1:3308/psf_test pnpm test:db
```

`.env` needs `DATABASE_URL`, `JWT_SECRET`, `EXPO_PUBLIC_API_BASE_URL`,
`EXPO_PUBLIC_EXPO_PROJECT_ID` (already present locally). Never commit it.

---

## 8. Gotchas that cost time (all already fixed — keep them fixed)

- **Run `pnpm verify` before pushing.** I pushed once after running `lint`
  *before* creating a new test file; CI failed on an unused variable.
- **Android release: build alone, then confirm both artifacts.**
  `scripts/android-release.sh all` intermittently aborts at
  `:app:packageReleaseBundle` with no error text (transient Gradle/VFS). Fix:
  `cd android && ./gradlew :app:bundleRelease`, then check
  `android/app/build/outputs/{apk,bundle}/release/`. Every `expo prebuild`
  regenerates `android/`, so a second script run deletes the artifact the first
  one built — run `all` once. (apk-only mode used to exit 1 after a successful
  build; fixed 2026-12-05.)
- **Wait for the desktop release run to finish before publishing the draft.**
  Publishing early left `latest.json` briefly without macOS.
- **Web settings live in IndexedDB**, not localStorage — E2E must assert through
  the UI, not `localStorage`.
- **Selection state on chips is inline-styled** (no class, no `aria-checked` in
  react-native-web); compare computed background colours.
- **Desktop toggle rows are `<label>` + hidden input** — click the label text,
  and dismiss toast overlays first or clicks are swallowed.
- **A `RouteErrorBoundary` must stay cheap to import.** It reaches
  `lib/error-navigation.ts` (a registered navigator) specifically so it does not
  import `expo-router`; a static import there breaks four screen tests.
- **`check:expo` follows Expo's remote compatibility list.** When Expo ships
  patches, even a docs-only push fails until the listed packages are bumped —
  that is the gate working, not a flake. `npx expo install --check` names the
  exact versions; bump them, rebuild Android, and update the artifact hashes.
- **Expo imports in the desktop graph must be aliased to stubs.** Shared storage
  reaches `expo-notifications` and `expo-secure-store`; both are stubbed under
  `desktop/src/lib` and aliased in `desktop/vite.config.ts`. Without the alias
  the bundler follows `expo` into `expo-modules-core`'s type-only `.js` shims and
  fails with "No matching export". Vite 8's optimizer honours `resolve.alias`
  (Vite 6 needed an extra esbuild mirror, now removed).
- **Root and `desktop/` must pin the same React version.** A split copy sends
  desktop-hook tests down a different React instance and fails with
  `Cannot read properties of null (reading 'useState')`; keep both at Expo's
  pinned version so pnpm dedupes.
- **Contracts `credentials/` is gitignored and CI-guarded.** Never force-add.

---

## 9. Release procedure (proven this session)

1. Bump version in `package.json`, `desktop/package.json`, `app.config.ts`
   (+`versionCode`), `desktop/src-tauri/{tauri.conf.json,Cargo.toml,Cargo.lock}`,
   `docs/store-listing.md`; add a `CHANGELOG.md` entry.
2. `pnpm verify` → must be green.
3. Commit, `git tag vX.Y.Z`, `git push origin main --tags`.
4. Wait for **CI** (3 jobs) and **Release Desktop** (3 platforms) to finish.
5. `gh release edit vX.Y.Z --draft=false`, confirm 14 assets and 11 manifest
   platforms.
6. Android: `scripts/android-release.sh all` alone; on AAB failure run
   `:app:bundleRelease`; upload APK+AAB+sha256 to `android-latest` and delete the
   previous version's assets.

---

## 10. Useful facts

- Prod API: `https://web.omnishop.siamcreations.app` (`/api/healthz`,
  `/api/status`, `/api/thumb/...`, `POST /api/client-errors`).
- Landing page: `https://omnishop.siamcreations.app` (separate Pages repo).
- Signing identity (unchanged): `CN=Product Stock Finder`, SHA-256
  `3d4b56423a21f076127dd5a29fd7116f8aa7f1ae2b59c0e05c9170c9ba549ecc`.
- Latest APK SHA-256: `e6aea9ae417398c14abeebaf0d5d04f80e544f53a685034c698880d1659cfac2`
- Latest AAB SHA-256: `f3ac9b89baba7c83a79c210a28b02397460c4b91ce1e577c8a1dabeaa3990406`
- Both rebuilt 2026-12-11 with the UX pass, react-native 0.88.2 and the
  foreground-start guard; versionCode 80, signed by the preserved identity.
- The AAB passed `bundletool validate` and `build-apks` (1.18.3); a launch +
  foreground-service smoke ran on an API 34 emulator using an x86_64 build of
  the same source. The ARM-only APK cannot run on x86 emulators
  (`couldn't find DSO libreactnative.so`); the recipe is in
  `docs/play-submission.md`.

- gh is authenticated as `pnoch`; `GIT_CONFIG_NOSYSTEM=1` is used for `gh`
  commands in this environment.
