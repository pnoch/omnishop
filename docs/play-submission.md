# Play Console submission — first production release

Step-by-step for the first upload. Listing copy, screenshots and the data-safety
answers live in `docs/store-listing.md`; this file is the console order plus the
values that exist only here. Play renames buttons between releases — the section
names below are stable even when the button labels are not.

## Before you start

- [ ] Play Console account approved. Choose personal vs organization once; the
      type cannot be converted, so a later switch means a second developer
      account plus an app transfer. No legal entity is registered yet, so only
      a **personal** account can be verified today: organization accounts
      require a legal entity, a D-U-N-S number and an official organization
      document. The developer name can be `SiamCreations` on either type, but a
      personal account still displays the holder's legal name, and its full
      address once the app monetizes.
- [ ] Upload key backed up: `credentials/keystore.properties` and the keystore it
      points at. The AAB is signed by `CN=Product Stock Finder`
      (`3D:4B:56:…:9E:CC`); Play App Signing enrolls on first upload and losing
      this key means a support ticket.
- [ ] AAB built: `android/app/build/outputs/bundle/release/app-release.aab`
      — package `app.siamcreations.omnishop`, versionCode 80.
- [ ] Review account created and verified (email + password you can hand over).
      Sign-up does not require verification, but review accounts should have it.
- [ ] These resolve:
      `https://web.omnishop.siamcreations.app/privacy`,
      `support@siamcreations.app`.
- [ ] Read `play-data-safety-audit.md`; the Data safety table below reflects the
      2026-12-31 audit.

**Decision (2026-12-14):** launch on a personal Play account under Panoch
Stitsart with the developer name `SiamCreations`. Company registration and the
organization account are deferred until there is traction; a new personal
account must pass closed testing with 12 testers for 14 days before production
access (§4).

## 1. Create the app

Play Console → All apps → Create app.

| Field | Value |
| --- | --- |
| App name | `OmniShop` |
| Default language | English (United States) |
| App or game | App |
| Free or paid | Free |
| Declarations | Accept the developer program policies |

## 2. App content (Policy → App content)

| Section | Answer |
| --- | --- |
| Privacy policy | `https://web.omnishop.siamcreations.app/privacy` |
| App access | Restricted → provide the review account and the note below |
| Ads | No ads |
| Content rating | Questionnaire — answers below |
| Target audience | 18+ (or 13+; never under 13) |
| News app | No |
| Data safety | Answers below |
| Foreground service | Data sync — justification below |
| Government app | No |
| Financial features | None |
| Health | No |

### App access text

```
OmniShop works without an account: search, watchlist, price alerts, reminders
and history are stored locally. The review account is for account-gated
features: cross-device sync, shared watchlists and push notifications.

  email:    review@siamcreations.app
  password: <the password you set>

Sign in from Settings -> Account. To check push, open
Settings -> Notifications -> Push diagnostics.
```

### Content rating questionnaire

Category: **Utility, Productivity, Communication or Other**.

- Violence, sexuality, language, controlled substances, gambling: **No**.
- User-generated content / social features: **Yes** — a signed-in user can share
  a watchlist by private link and other signed-in users can join it. No public
  posting, chat, comments or media upload.
- Location sharing: **No**.
- Purchases: **No**.
- Ads: **No**.

Expect Everyone / PEGI 3.

### Data safety

Evidence and the full inventory: [`play-data-safety-audit.md`](play-data-safety-audit.md).

Collected:

| Type | Purpose | Optional? |
| --- | --- | --- |
| Personal info → Email address | account, sync | Yes — the app works signed out |
| Personal info → Name (display name) | shown to you and on shared lists | Yes |
| Personal info → User IDs (numeric account id) | account identity, device list, sync | Yes |
| App activity → Other user-generated content (watchlist, alerts, reminders, restock watches, sourcing values, imported lists, shared-list titles) | app functionality, sync | Yes |
| App activity → In-app search history (queries sent to a marketplace, used-parts source or AI provider to fulfil a search; direct-store discovery sends only a fixed category or known-model phrase; not retained by us) | app functionality | Yes — only when you search |
| Device or other IDs (device id, push token) | notifications, device list | Yes |
| App info and performance → Crash logs, Diagnostics | diagnose crashes | No — automatic when reporting is configured |

- Shared with third parties: **No for advertising or analytics.** To fulfil a
  request you initiate, search queries/product context go to the distributor or
  AI provider you selected; account email goes to the transactional email
  service, push tokens to Expo/FCM, and crash reports to the reporting service.
  These providers process on our behalf or at your direction. Confirm the
  Console's treatment of user-initiated AI/distributor requests — if it counts
  as sharing, mark the search/AI row as shared instead of claiming otherwise.
- Encrypted in transit: **Yes**.
- Deletion: **Yes** — in-app Settings → Account → Delete Account; the public URL
  above documents the email path as well. Live rows are removed immediately;
  encrypted backups roll off after seven daily snapshots.
- Data deletion URL: `https://web.omnishop.siamcreations.app/privacy`.

### Foreground service declaration

Android 14+ requires a declaration for foreground services. The app runs one
`dataSync` service while background refresh is enabled.

**Type:** Data sync.

```
OmniShop's background refresh keeps the user's watchlist prices and stock status
up to date while the app is closed. The data sync service periodically fetches
public product pages for the items the user is tracking, stores the updated
prices and availability for the user's own watchlist, and shows a persistent,
user-dismissible notification while it runs. The user enables it explicitly in
Settings and can stop it at any time from the notification or the toggle. The
service does not upload content from the device.
```

Android 15 caps dataSync services at six hours per day; the app catches the
rejected start, stops the service and falls back to periodic WorkManager checks.
If review rejects the dataSync classification, ship a build without the
foreground service and keep the WorkManager path.

## 3. Store listing

| Field | Value |
| --- | --- |
| App name | `OmniShop` |
| Short description | copy from `docs/store-listing.md` |
| Full description | copy from `docs/store-listing.md` |
| App icon | `store-assets/play/app-icon-512.png`, generated from `assets/images/icon.png` by `pnpm store:assets` |
| Feature graphic | `store-assets/play/feature-graphic-1024x500.png`, 1024×500 |
| Phone screenshots | `store-assets/play/`, 1080×1920, at least two |
| Category | Tools (Shopping is the alternative) |
| Contact email | `support@siamcreations.app` |
| Website | `https://omnishop.siamcreations.app/` |

## 4. Internal testing

1. Test and release → Testing → Internal testing → Create new release.
2. Upload the AAB and accept Play App Signing on the first upload.
3. Release name `5.32.69 (80)`, notes "First internal build."
4. Add testers (email list or Google Group), save, review, start rollout.
5. Open the opt-in link on the device, install, sign in.

Then run the killed-app drill in `docs/releasing.md` → Android push (FCM).

### Pre-upload checks (per artifact)

The one-command gate:

```bash
pnpm android:preflight
# also validate the bundle and build a universal APK inside the gate:
BUNDLETOOL_JAR=~/bundletool.jar pnpm android:preflight -- --require-bundletool
```

It checks both artifact hashes, package name, `versionName` against
`package.json`, `versionCode` against `app.config.ts`, targetSdk 36, both
ABIs, the preserved signing SHA-256, the review-sensitive permissions and the
Play image dimensions. `--skip-store` runs the artifact checks alone. The
store-images check expects `pnpm store:assets` to have run.

The underlying bundletool commands remain useful for a manual inspection:

```bash
# bundletool: https://github.com/google/bundletool/releases
java -jar bundletool.jar validate \
  --bundle=android/app/build/outputs/bundle/release/app-release.aab
java -jar bundletool.jar build-apks \
  --bundle=android/app/build/outputs/bundle/release/app-release.aab \
  --output=/tmp/app.apks --mode=universal --overwrite
unzip -l /tmp/app.apks        # universal.apk must be present
```

The 2026-12-28 build passed both: package `app.siamcreations.omnishop`,
versionCode 80, targetSdk 36, native code `arm64-v8a` + `armeabi-v7a`.
`build-apks` re-signs with the local debug key (normal); Play re-signs with the
app signing key.

### Device smoke test (before production)

The automated path:

```bash
pnpm android:check -- --serial <adb-serial>   # single connected device: pnpm android:check
```

It installs the release APK, dismisses onboarding and the notification prompt,
grants the overlay permission with `appops`, enables Background refresh, then
verifies the foreground service and its notification channel. `--apk=<path>`
tests another artifact and `--skip-install` reuses the installed app. Tested on
an Android 14 (API 34) emulator; the manual steps below remain for a first look
or a device whose UI differs.

The release APK was launch-tested on an Android 14 (API 34) emulator built for
x86_64. The ARM-only release artifact cannot run on an x86 emulator
(`couldn't find DSO libreactnative.so`), so for an emulator build:

```bash
cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64
# temporarily replaces the ARM APK; restore/rebuild before uploading
```

On a physical ARM device (preferred) or the x86 build:

1. `adb install -r android/app/build/outputs/apk/release/app-release.apk`
2. Launch and finish onboarding.
3. Settings → Background Refresh → enable. The system "display over other apps"
   screen opens; allow it, return, and enable the toggle if it did not settle.
4. Confirm the service and its notification:

```bash
adb shell dumpsys activity services app.siamcreations.omnishop | grep OmniShopForegroundService
adb shell dumpsys notification --noredact | grep -i omnishop_background_refresh
```

5. Force-stop and reopen: the service should resume when the app is foregrounded.
6. Android 15+: the system stops `dataSync` after six hours per day; the app
   catches the rejected start and falls back to WorkManager checks.

For scripted runs, grant the overlay without the settings screen:

```bash
adb shell appops set app.siamcreations.omnishop SYSTEM_ALERT_WINDOW allow
```

### Closed testing (new personal accounts)

A personal developer account created after 13 November 2023 cannot publish to
production until 12 testers have stayed opted in to a closed test for 14
continuous days. Treat it as the launch gate, not an optional trial. The
tester roster, 14-day script and feedback template are in
`docs/closed-testing.md`.

1. Test and release → Testing → Closed testing → Create track.
2. Add at least 12 testers (email list or Google Group). They must accept the
   opt-in link, install the build, and stay opted in for the full window.
3. Roll out the same AAB, collect feedback and fix blockers.
4. After the window, apply for production access in the closed-testing
   dashboard and wait for Google's review.

Organization accounts are exempt from the 12-tester rule; that is the main
reason to revisit incorporation once the app has traction.

## 5. Production

1. Test and release → Production → Create new release.
2. Add the same AAB from the library, or promote the internal release.
3. Roll out to 20% first, or 100% if you are comfortable.

## 6. What reviewers may ask

The only unusual permission is `SYSTEM_ALERT_WINDOW`. If asked, paste:

```
OmniShop uses a 1x1, non-focusable, non-touchable overlay solely to keep a
WebView alive while it refreshes public distributor price pages in the
background. It never draws over other apps' content, captures input, shows ads,
or serves any purpose other than the user's own background price checks. The
user can deny "display over other apps"; the app then falls back to periodic
background checks without the overlay.
```

A build without the overlay module is the fallback if review rejects it. The cost
is background refresh frequency, not correctness.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| "Version code 80 has already been used" | Bump `versionCode` in `app.config.ts` and rebuild; never reuse a code. |
| "App bundle was signed with the wrong key" | Compare `keytool -printcert -jarfile` with `3D:4B:56:…:9E:CC`. |
| Data-safety mismatch | The form must match the merged manifest and `docs/store-listing.md`. |
| Push never arrives | `pnpm check:push`, then test the phone's row from another device in Push diagnostics. |
| "App not available in your country" | Check Production → Countries. |
