# Store Listing — OmniShop

Copy for App Store Connect and Google Play Console. Keep this in sync with
`app.config.ts` (name, bundle id, version) and `eas.json` (submit profiles).
The Play Console click-path is in `docs/play-submission.md`; the App Store
Connect equivalent is in `docs/ios-submission.md`.

## Identity

| Field | Value |
| --- | --- |
| App name | OmniShop |
| iOS bundle id | `app.siamcreations.omnishop` |
| Android package | `app.siamcreations.omnishop` |
| Version | `5.32.69` (EAS `appVersionSource: remote` manages build numbers) |
| Category | Utilities |
| Price | Free |

## Short description (Play Store, 80 chars max)

> Search worldwide across 33 electronics distributors and stores.

## Full description

> OmniShop searches products worldwide across 33 global electronics
> distributors and 10 direct brand stores. Search by product name, exact model,
> OEM number, specs, budget or delivery preference, then compare direct delivery
> and forwarding options before tracking the exact offer.
>
> Compare prices and stock across distributors and supported direct stores,
> choose an exact retail variant where available, and see delivery estimates to
> your country. Add manual shipping quotes, forwarding countries and import
> estimates to compare landed costs. Used car parts can be searched by OEM
> number or vehicle year, make, model and part name.
>
> FEATURES
> • Natural-language product search with budgets, currencies and follow-up constraints
> • 145 catalog products plus direct retail tracking across 28 shopping categories
> • Exact retailer variant selection with separate price and stock tracking
> • 33 distributor price comparison, price history charts and seller health checks
> • Used car parts search by OEM code or vehicle details
> • International delivery comparison for direct routes, multiple forwarding countries, flat fees, per-kg rates and manual quotes
> • Delivered-price alerts and import estimates for destinations worldwide
> • 44 display currencies with live exchange rates
> • Watchlist tags, sorting, grouping, restock watches and back-order reminders
> • Works offline; syncs across your devices when you sign in
>
> No ads or tracking SDKs. No checkout: links open the seller page. Prices,
> stock, tax and delivery estimates must be confirmed with the seller.

## Keywords (App Store, 100 chars max)

> mikrotik,ubiquiti,network,switch,router,price,stock,alert,watchlist,distributor,hardware

## Support / legal URLs

| Field | Value |
| --- | --- |
| Privacy policy | `https://web.omnishop.siamcreations.app/privacy` (served by the SPA; override with `EXPO_PUBLIC_PRIVACY_URL`) |
| Support email | `support@siamcreations.app` (override with `EXPO_PUBLIC_SUPPORT_EMAIL`) |
| Marketing URL | `https://omnishop.siamcreations.app/` |

## Required assets

| Asset | Requirement | Source |
| --- | --- | --- |
| App icon | 1024×1024 PNG, no alpha (iOS); 512×512 (Play) | `assets/images/icon.png` |
| iPhone screenshots | 6.7" (1290×2796), 3–10 each | `pnpm store:assets` |
| iPad screenshots | 12.9" (2048×2732), since `supportsTablet` is true | `pnpm store:assets` |
| Android screenshots | Phone (1080×1920), 2–8 each | `pnpm store:assets` |
| Feature graphic | 1024×500 (Play) | `pnpm store:assets` |
| App preview video | Optional | — |

### Generating the images

```bash
# Capture the deployed app so real product images load (recommended):
STORE_BASE_URL=https://web.omnishop.siamcreations.app pnpm store:assets

# Or drive the local web export (local-only mode; product images are placeholders):
pnpm build:web
pnpm store:assets
```

The screenshots use a seeded demo watchlist (a few catalog products, an alert,
a reminder) and contain no user data. The feature graphic is composed from the
app icon and brand colours. Review the output before uploading; the iPad set is
only needed while `supportsTablet` remains true.

## Data safety / privacy answers

- **Data collected:** email address, display name (optional), hashed password,
  user IDs (account id), device identifiers, user content
  (watchlist/alerts/reminders/notification history, delivery estimates and
  seller quotes), in-app search history, and crash diagnostics (error message,
  stack trace, sanitized screen path, platform).
- **Purpose:** app functionality, account management, and notifications. Crash
  diagnostics are used only to diagnose and fix crashes.
- **Shared with third parties:** no for advertising or analytics. User-initiated
  requests send search queries or product details to the chosen marketplace,
  used-parts source, AI provider or public seller page. Direct-store discovery
  sends only a fixed category or known-model phrase, not the shopper's full search text.
  Account email goes to the transactional email service, push tokens to
  Expo/FCM, and crash reports to the reporting service when configured.
- **Local only:** recent searches and up to 12 recently viewed product IDs stay
  on the device, are account-isolated and never sync. Marketplace cookies and
  imported/exported files also stay on the device.
- **Encrypted in transit:** yes (HTTPS).
- **Retention:** account data until deletion; crash reports follow the
  error-reporting project's retention (90 days by default). Nothing is stored
  while `ERROR_REPORTING_DSN` is unset. Encrypted backups roll off after seven
  daily snapshots.
- **Deletion:** in-app via Settings → Account → Delete Account (type `DELETE`,
  then the account email), which also wipes the local copy including recent
  local activity. Without installing the app, the same button is reachable in
  the web app, or email the support address from the account address.
- **Delete account URL:** `https://web.omnishop.siamcreations.app/privacy` —
  public, no install required, and it documents both paths. Paste this into the
  Play Console field. The web app's Settings → Account has the same button, so a
  reviewer can complete deletion in a browser.
- **Permissions declared** (read from the built APK, not the source config):
  - runtime/special: `POST_NOTIFICATIONS`, `SYSTEM_ALERT_WINDOW` (the 1x1
    non-interactive overlay used to render pages while refreshing prices in the
    background; Play shows it as "display over other apps"), and
    `READ/WRITE_EXTERNAL_STORAGE` scoped to `maxSdkVersion=32`, so Android 12
    and below only;
  - normal/system, never prompted: `INTERNET`, `VIBRATE`,
    `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_DATA_SYNC`,
    `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `ACCESS_NETWORK_STATE`, plus
    library-internal entries (`USE_BIOMETRIC`/`USE_FINGERPRINT` are declared by
    expo-secure-store but the app never requests biometric auth; also C2DM
    receive, Samsung badge, Play install referrer).
  - No contacts, location, camera, microphone, SMS, or phone-state permission.
- **targetSdk 36** (Play's current requirement); cleartext traffic is disabled
  by the network security config except loopback/emulator hosts, and
  `allowBackup=false` keeps adb/cloud backups from extracting local data.

## Submission commands

```bash
eas build --platform ios --profile production
eas build --platform android --profile production
eas submit --platform android --profile production   # track: internal, draft
eas submit --platform ios --profile production       # prompts for ascAppId
```

`eas submit` for iOS needs the App Store Connect app id (`ascAppId`) and an
Apple ID / app-specific password, or an API key — EAS prompts on first run.
