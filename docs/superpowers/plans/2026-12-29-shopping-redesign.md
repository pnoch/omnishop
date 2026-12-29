# Shopping redesign implementation plan

> **For agentic workers:** Use test-driven development and independent verification for the client surfaces below.

**Goal:** Bring the approved shopping prototype to all clients while retaining OmniShop's real monitoring and comparison tools.

**Architecture:** Keep shared storage, pricing and query logic. Use native Expo controls and responsive desktop React components. The existing storage factory supplies local recents to both clients.

**Tech Stack:** React Native, Expo Router, Tauri React, Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-shopping-redesign-design.md`

## Global constraints

Start from f2d9d789, local only. No paid requests, sample data, release changes, provider activation or deployment. Use the approved `dist/OmniShop-Home-Search-preview.png`. Preserve accessibility, dark mode, stable IDs, data and existing flows. Each task starts with a failing behavior test and runs the relevant Vitest file after implementation.

## Review focus

- Empty home must support discovery without seeded prices. Recently viewed must respect account changes and clear data.
- Exact model and mixed-source search must not split sellers or merge accessories.
- Preserve manual quote inputs while changing display currency or destination.
- First watchlist product visible at 320 × 640; last action reachable above the dock.
- Settings jumps, deep links, keyboard and alert actions remain accessible.

### Task 1: Shared local history, product details

- [x] In `tests/recent-products.test.ts` assert duplicate promotion, 12 IDs, clearing and isolation. Implement `getRecentProductIds():Promise<string[]>` and `recordRecentProduct(id:string):Promise<void>` via `lib/storage/index.ts` and `desktop/src/storage.ts`.
- [x] Update `app/product/[id].tsx`, `desktop/src/pages/ProductDetail.tsx` and their header components. Record loaded products, surface the photo, summary, pricing basis, history and actions. Verify detail routes and preserved operations.

### Task 2: Expo Home and navigation

- [x] Test For you, recent navigation, saved and empty behavior. Implement `app/(tabs)/index.tsx`, `app/(tabs)/_layout.tsx` and `components/home/` with featured products, Home sections, real activity, floating navigation and safe-area clearance. Use task 1 storage and `/search?q=...`.

### Task 3: Desktop Home and navigation

- [x] Test fresh and returning shopper flows. Implement `desktop/src/pages/Home.tsx`, `desktop/src/components/home/` and `desktop/src/components/Sidebar.tsx` with matching shelves and search navigation to `/search?q=...`. Use task 1 via storage.

### Task 4: Search across clients

- [x] Exercise exact match, two columns, mixed rows, save and compare actions and destination changes in `tests/discover-search-integration.test.tsx` and `desktop/tests/grouped-search.test.tsx`. Implement `app/search.tsx`, `components/search/`, `desktop/src/pages/Search.tsx`, `desktop/src/components/search/`, `desktop/src/components/SearchModal.tsx` and shared `hooks/use-grouped-search.ts`. Accept q on navigation; preserve source actions and saved preferences. Keep full-width comparisons.

### Task 5: Watchlist and alerts

- [x] Test compact saved list and alert tabs. Update Expo `app/(tabs)/watchlist.tsx`, `alerts.tsx`, associated components and desktop `Watchlist.tsx`, `Alerts.tsx` with accessible secondary controls. Check remove/undo, reminders and rearm.

### Task 6: Settings

- [x] Test group navigation and reachability. Update `app/(tabs)/settings.tsx`, `desktop/src/pages/Settings.tsx` and associated settings components. Keep account, delivery, notifications, appearance, advanced options and Rates accessible without losing edits.

### Task 7: Integration

- [x] Run `pnpm check`, `pnpm check:desktop`, `pnpm lint`, `pnpm test`, `pnpm --filter desktop test`, both UI builds, web/desktop audits and smoke tests, Android release emulator checks and independent review. Capture screenshots. Verify `git diff --check` and keep changes on the local branch.
