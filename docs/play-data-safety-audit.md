# Play data-safety audit — 2026-12-31

Scope: the data the shipped app actually stores, sends and deletes, compared
with [`docs/play-submission.md`](play-submission.md), [`app/privacy.tsx`](../app/privacy.tsx)
and the Data safety answers. Evidence comes from the schema, the request
routes and the release APK's permission dump.

## Data inventory

| Data | Stored where | Leaves the device | Declared before |
| --- | --- | --- | --- |
| Email, display name, numeric account id, password hash | `users` row / server | Yes, when signed in | Email and name; **account id missing** |
| Watchlist, alerts, reminders, restock watches, settings, sourcing values | local storage + `watchlist_items`, `price_alerts`, `back_order_reminders`, `app_settings` | Yes, when signed in | Other user-generated content |
| Device id, push token | `device_push_tokens`, `device_notification_configs`, local | Yes, when signed in / notifications enabled | Device or other IDs |
| Crash message, stack, route, platform, release | `POST /api/client-errors`; forwarded only when `ERROR_REPORTING_DSN` is set | Yes | Crash logs / diagnostics |
| Search queries | recent searches locally; `products.searchStores` sends only a fixed category or model phrase, while `products.searchEbay` / `products.searchRrr` / `products.searchWeb` / `discovery.discover` forward the submitted query | Yes, to the marketplace, storefront or AI provider used to fulfil it | In-app search history; direct-store and used-parts forwarding disclosed 2026-12-31 |
| Recently viewed product IDs | local storage only, account-isolated, newest first, max 12 | No | **Local only, not synced or collected** |
| AI prompt/product context and optional BYO provider key | key in device secure storage; key sent per request in headers; prompts sent to the configured provider | Yes, to the chosen provider; key never persisted server-side | **Missing from the policy** |
| Marketplace cookies | WebView / native cookie manager, device only | No | Not described |
| Imported/exported backup and CSV files | device file system | No | Not described |
| Encrypted database backups | `db-backups` release, seven daily snapshots | No app collection; server-side copy | **Retention after deletion missing** |

## Findings and fixes

1. **Backups outlive account deletion (high).** Account deletion removes the
   live rows (`deleteUserById` cascades; `push_delivery_log` and device labels
   are cleaned explicitly), but encrypted dumps remain for up to seven daily
   snapshots. The privacy policy now says so.
2. **AI keys and prompts were undisclosed (high).** `userLlmConfigFromHeaders`
   reads `x-llm-key`/`x-llm-provider`; the key is used per request and never
   persisted server-side, while prompts go to the configured provider. The
   policy now explains both. The Play “shared” answer must not be an
   unqualified “No”; the runbook now names the user-initiated provider request.
3. **Numeric account id was missing from the Data safety table (medium).**
   Added as `Personal info → User IDs`; device ids remain separate.
4. **Search queries were missing (medium).** Queries are sent to eBay or the
   configured AI provider to fulfil a search; they are not retained by us.
   Added as `App activity → In-app search history` with the user-initiated
   request caveat.
5. **Crash reporting wording implied an external service even when the DSN is
   unset (low).** The client posts to our server; the server forwards only when
   reporting is configured. The policy now says that.
6. **Local-only data was undocumented (low).** Marketplace cookies and
   imported/exported files stay on the device; the policy now says so.
7. **Direct-store discovery and used-parts forwarding were undocumented (medium).**
   Direct-store discovery sends only a fixed category or known-model phrase to
   allowlisted Shopify storefronts; the shopper's full search text stays local. Saving a
   direct-store product shares its public product page and variant identity for
   price, stock, photo and product-weight refresh where provided. Used-parts, eBay, RRR and optional Brave web
   searches forward the relevant query to that provider; eBay also receives the
   chosen delivery country for shipping estimates. The policy now describes
   all three.
8. **Recent local activity needed clarification (low).** Recent searches,
   saved search setups, their result baselines, comparison item snapshots and
   up to 12 recently viewed product IDs stay local, are account-isolated and are
   never synced. The policy now states this explicitly.

## Recommended Data safety answers

- **Collected:** email address, name, user IDs (account id), other
  user-generated content (watchlist, alerts, reminders, sourcing/imports,
  delivery estimates and seller quotes), in-app search history, device or
  other IDs, crash logs and diagnostics. Recent searches and recently viewed
  product IDs remain on-device and are not declared as collected.
- **Shared:** no for advertising or analytics. User-initiated requests are sent
  to the distributor/AI provider you choose; account email goes to the
  transactional email service, push tokens to Expo/FCM, crash reports to the
  reporting service. Confirm in the Console whether Google treats a
  user-directed AI/distributor request as “shared”; if yes, mark the
  corresponding app-activity row as shared rather than claiming otherwise.
- **Security:** encrypted in transit (HTTPS).
- **Deletion:** in-app Settings → Account → Delete Account, plus the public
  email path. Live rows are removed immediately; encrypted backups roll off
  after seven daily snapshots.
- **Not collected:** photos/videos, contacts, precise location, health,
  financial account data, ads/tracking identifiers.

## Verification

- APK permission dump: 32 declared permissions, including the review-sensitive
  `SYSTEM_ALERT_WINDOW` and `FOREGROUND_SERVICE_DATA_SYNC`; no camera, contacts
  or precise-location permission.
- `deleteUserById` cascade and explicit device cleanup verified in
  `server/db-users.ts`.
- `pnpm android:preflight` verifies the artifact identity and permission set.
