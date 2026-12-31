# Closed testing — Android launch kit

Google Play requires a new personal developer account to run a closed test with
**12 testers for 14 continuous days** before it can publish to production. This
kit turns that requirement into a repeatable run: who to recruit, what to ask
them to do each day, how to collect findings, and when to apply for production
access. Console mechanics live in `docs/play-submission.md` §4.

Confirm the current wording and UI in Play Console before starting; Google
changes the labels and the exact requirement.

## Pass/fail rules

- The developer account is **personal** and was created after 13 November 2023.
- At least **12 testers** are opted in **at the same time** for **14 continuous
  days**. Internal testing time does not count.
- Testers must be real people using their own Google accounts. Do not fill the
  roster with the developer's own accounts.
- The count must never drop below 12 during the window. If someone opts out,
  replace them and keep the remaining testers in place; a gap can reset the
  clock.
- After the window, apply for production access from the closed-testing
  dashboard and answer Google's questions about recruitment, feedback and what
  changed.

## Before the window opens

- [ ] AAB built and `pnpm android:preflight` passes; versionCode and versionName
      match `app.config.ts` and `package.json`.
- [ ] Closed-testing track created and the AAB uploaded; release notes say what
      is new and what to test.
- [ ] 12+ testers recruited, with a private Google Group or email list. **Do not
      commit tester names or emails to this repo.**
- [ ] A support channel exists (group chat or email) with a stated response
      time; testers know where to report.
- [ ] Privacy policy and data-safety answers are current:
      `docs/play-data-safety-audit.md` (2026-12-31),
      `https://web.omnishop.siamcreations.app/privacy`.
- [ ] FCM decision recorded. If push is configured, the AAB contains
      `google-services.json` and `pnpm check:push` passes; if not, mark the push
      steps below as N/A.

## Day 0 — onboarding (each tester)

1. Open the opt-in link, accept, and install from Google Play.
2. Create an account or sign in; confirm the email verification flow if shown.
3. Allow notifications. Open Settings → Background Refresh, enable it, and
   grant "display over other apps" if prompted.
4. Add three products: one in stock, one on back order, one out of stock.
5. Open Settings → About and note the version.
6. Post this in the support channel: device model, Android version, app version,
   and the three products added.

Ask testers to keep the app installed and opted in for the full window, even on
days with no specific task.

## 14-day script

Each row is a testers' task and the observation to report. Testers should not
force-stop the app unless the step says so.

| Day | Task | Report |
| --- | --- | --- |
| 1 | Browse Home, Discover, Drops, Watchlist, Alerts, Rates and Settings; search a natural-language query, then replace it with only a budget or stock constraint | Crashes, blank screens, wrong counts, follow-up losing the product, slow first load |
| 2 | Open a catalog product (distributor rows, best price, sparkline, compare screen); search a direct-store product, choose an exact variant and reopen it from Saved | Missing distributors, wrong currency or variant, broken chart, wrong price or stock |
| 3 | Set a price alert below the current best price; wait for a price check | Alert appears in Alerts; notification wording; no duplicate alerts |
| 4 | Change the alert target, disable and re-enable it, delete one alert | State survives app restart and syncs |
| 5 | Add a back-order reminder for tomorrow; add a restock watch on an out-of-stock item | Reminders tab shows both; no phantom notifications |
| 6 | Leave Background Refresh on for a full day; reopen the app | Prices refreshed, no crash, battery use acceptable |
| 7 | Trigger the diagnostics test push (Settings → Notifications → Push diagnostics, or the You screen) with the app in the foreground and then killed | Push arrives in both states; if it does not, record the device and Android version |
| 8 | Sign in on a second device (or the web app); edit the watchlist on one | Change appears on the other after sync; no duplicate products |
| 9 | Delete a product on one device, then sync the other | Tombstone respected; product does not reappear |
| 10 | Set a destination, add a forwarding country and seller quote, compare delivery routes and import estimates, then change display currency and theme | Route totals, tax/duty line and converted prices are plausible; settings persist |
| 11 | Turn on airplane mode, open the app, then restore network | Clear offline state; recovers without a restart |
| 12 | Add tags to two products and filter the watchlist; run a used-parts search by OEM number or vehicle | Filters match; orphaned tags ignored; parts results are labelled and fitment is not overclaimed |
| 13 | Use the app normally; open Statistics and Distributor health from the You screen | Numbers match the watchlist; blocked distributors are labelled |
| 14 | Final pass: repeat the flows you use most; report anything still open | Confirmation that the build is usable for two weeks |

If FCM is not configured, replace day 7 with: leave the app open, set a
reminder two minutes out, and confirm the local notification fires. Record in
the summary that killed-app push was not tested.

## What to report

Use this template in the support channel:

```
Device / Android:
Build (Settings → About):
Area (Home / Watchlist / Product / Alerts / Reminders / Rates / Settings / Sync):
Steps:
Expected:
Actual:
Frequency (once / sometimes / always):
Screenshot or screen recording:
```

Severity, so the launch decision is unambiguous:

- **P0** — crash, data loss, account takeover, wrong price that could cause a
  bad purchase.
- **P1** — a core flow is blocked (cannot add a product, cannot set an alert,
  cannot sign in, notifications never arrive).
- **P2** — wrong but non-blocking data, layout breakage, confusing copy.
- **P3** — polish.

Do not ask testers for passwords, payment details or personal documents.

## Roster (keep outside the repo)

Track the window privately; the Play Console shows opt-in status, but a local
sheet makes gaps obvious.

| # | Tester | Google account | Device / Android | Opted in (date) | Last active | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| … | | | | | | |

## Production access checklist

- [ ] 12+ testers have been opted in for 14 continuous days; no gap.
- [ ] No open P0 or P1 findings; P2s are either fixed or accepted with a note.
- [ ] The final AAB on the closed track is the one that passed
      `pnpm android:preflight`.
- [ ] Background refresh and (if enabled) killed-app push were exercised on a
      physical device.
- [ ] The data-safety answers and privacy policy match what the build actually
      sends and stores.
- [ ] Feedback summary written: what testers reported, what changed, what is
      deferred.
- [ ] Production access requested in Play Console; keep the closed test running
      until it is granted.
