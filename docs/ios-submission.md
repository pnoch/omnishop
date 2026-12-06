# App Store Connect submission — first release

Companion to `docs/play-submission.md`. Listing copy and screenshots live in
`docs/store-listing.md`; this file is the App Store order and the Apple-only
answers. Labels in App Store Connect change between releases; the section names
below are stable.

## Before you start

- [ ] Apple Developer Program membership (individual or organization).
- [ ] App ID `app.siamcreations.omnishop` created. Apple sign-in uses the
      server's web OAuth flow (Services ID + `omnishop:/oauth/callback`), so no
      native `com.apple.developer.applesignin` entitlement is involved.
- [ ] Review account created and verified (email + password you can hand over).
- [ ] Privacy policy and support URL resolve.
- [ ] Screenshots and icon generated: `pnpm store:assets`.

## 1. Create the app record

App Store Connect → My Apps → **+** → New App.

| Field | Value |
| --- | --- |
| Platform | iOS |
| Name | `OmniShop` |
| Primary language | English (U.S.) |
| Bundle ID | `app.siamcreations.omnishop` |
| SKU | `omnishop-ios` (your choice; immutable) |
| User access | Full |

## 2. App Privacy

Answer in App Store Connect → App Privacy. Apple's buckets differ from Play's:

**Data linked to you**

| Type | Purpose |
| --- | --- |
| Contact Info → Email Address | App Functionality (account, sync) |
| Contact Info → Name (optional display name) | App Functionality |
| User Content → Other User Content (watchlist, alerts, reminders) | App Functionality |
| Identifiers → Device ID | App Functionality (device list, push) |

**Data not linked to you**

| Type | Purpose |
| --- | --- |
| Diagnostics → Crash Data | App Functionality |

Crash reports carry no account id, device id, or query string — only the error,
stack, sanitized screen path and platform — so "not linked" is the accurate
answer. (The Play form does not make this distinction, so both answers can stay
consistent.)

- Used for tracking: **No**.
- Data deletion: **Yes** — in-app Settings → Account → Delete Account, and the
  public URL documents the email path.

## 3. Age rating

No objectionable content: no violence, sexual content, profanity, drugs,
gambling, or ads. The only user-to-user feature is a shared watchlist reachable
by private invite link — no public feed, chat, or media upload. Answer the
questionnaire honestly; expect the lowest rating Apple offers for the age bands
you select.

## 4. Screenshots, icon, previews

| Asset | Requirement | Source |
| --- | --- | --- |
| iPhone 6.7" | 1290×2796, 3–10 shots | `store-assets/ios/*.png` |
| iPad 12.9" | 2048×2732, 3–10 shots | `store-assets/ios-ipad/*.png` |
| App icon | 1024×1024 PNG, **no alpha** | `assets/images/icon.png` |
| App previews | optional | none |

The iPad set is required because `ios.supportsTablet` is true. Do not remove
`supportsTablet` just to skip the screenshots — the app does render on iPad.

## 5. Build and upload

```bash
eas build --platform ios --profile production
eas submit --platform ios --profile production
```

`eas.json` sets `appVersionSource: remote`, so EAS manages the build number and
increments it on each production build. The first `eas submit` prompts for the
App Store Connect app id (`ascAppId`) and either an Apple ID with an
app-specific password or an API key.

Then use **TestFlight** internal testing before submitting for review.

## 6. Review notes

Paste into App Review Information:

```
OmniShop is a price and stock tracker. All core functionality works without an
account; the review account is for cross-device sync, shared watchlists and
push notifications.

  email:    review@siamcreations.app
  password: <the password you set>

Background refresh uses BGTaskScheduler (a processing task). There is no
overlay, no advertising, and no third-party tracking SDK. Prices are read from
public distributor pages; no user data is sent to them.
```

Sign in with Apple is offered beside Google
(`components/settings/account-oauth-buttons.tsx`). Guideline 4.8 applies: if
Google sign-in is enabled, Apple sign-in must be too — enable both on the server
before submitting. The button opens the server's Apple OAuth URL in an auth
session; the app does not use native Apple authorization, so do **not** set
`ios.usesAppleSignIn` unless you later migrate to `expo-apple-authentication`.

## 7. Export compliance

Already answered by the build: `ITSAppUsesNonExemptEncryption: false` in
`app.config.ts`. The app uses only standard HTTPS, so App Store Connect should
not re-ask on every upload.

## 8. Privacy manifest

Apple requires `PrivacyInfo.xcprivacy` for required-reason APIs. Expo and React
Native dependencies ship theirs. Before submitting, confirm the archive contains
them (Xcode Organizer → Generate Privacy Report, or inspect the `.ipa` for
`PrivacyInfo.xcprivacy`). If Apple emails about a missing reason, add the
declaration to the app's own manifest and rebuild.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| "OAuth not configured" when tapping Apple | Set the Apple client id/secret and redirect URI on the server; the button appears only when the providers endpoint reports Apple. |
| "Missing beta entitlement" | Use EAS-managed credentials or an App Store distribution profile. |
| iPad screenshots rejected | `supportsTablet: true` requires them; regenerate with `pnpm store:assets`. |
| Build number already used | EAS remote versioning increments on the next production build. |
| Reviewer cannot exercise sync or push | Provide the review account; the app works signed out, but those features need it. |
