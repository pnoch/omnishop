# Grouped shopping search implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give shoppers one expandable result per identifiable product and a clear way to compare sellers across platforms.

**Architecture:** Merge independently loaded, query-scoped results in shared TypeScript. Keep seller actions in the existing platform components and use the same comparison rules on each client.

**Tech Stack:** TypeScript, React Native, React, tRPC, Drizzle, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-grouped-search-design.md`

## Global constraints

- Preserve the existing uncommitted search changes, version and deployment settings. No push, paid activation, new persistence or background monitoring.
- Keep Brave explicit and RRR restricted to submitted exact codes. Only read distributor cache on expansion. Keep browser fallback and retry controls.
- Preserve seller tracking, manual quotes, filters, tags and accessibility. Never infer fitment or free shipping.

## Review focus

- Leading zeros and variant suffixes survive grouping.
- Unknown makes stay separate from confirmed makes.
- Missing FX or a different destination cannot produce a budget claim.
- Late results cannot overwrite a new query.
- Collapsing a group preserves quotes and tracking choices.

### Task 1: Product identity and comparison

- [ ] Write `tests/grouped-search.test.ts` for `groupResults` in `lib/grouped-search.ts`. Assert `expect(groups.map(g=>g.offers.length)).toEqual([2,1,1])` for two unknown-make manufacturer codes `00123`, one known Volvo `00123`, and one `123`. Test visible markings, suffix variants, condition, duplicate item IDs and title-only matches separately.
- [ ] Run `pnpm exec vitest run tests/grouped-search.test.ts` and confirm missing grouping behavior.
- [ ] Implement `groupResults(input: SearchInput): ProductGroup[]` using catalog ID or structured make, manufacturer number and condition. Use the existing source types in a discriminated union. Preserve standalone possible matches and deduplicate by stable source IDs and canonical URLs.
- [ ] Add budget tests in `tests/search-offers.test.ts`: `expect(budgetLabel('under USD 100',100,'USD')).toBe('Over budget')`; inclusive limits accept equality. Missing rates, partial totals and destination conflicts must return “Budget unconfirmed.” Verify failure, then implement `budgetLabel(budget:string,total:number|null,currency:string):string` in `lib/search-offers.ts`. Use `pricedRoutes` and saved settings; sort only comparable totals and keep incomplete offers visible.
- [ ] Run both test files and confirm all assertions pass. Review the scoped diff.

### Task 2: Cache and query lifecycle

- [ ] Add `tests/routers-guards.test.ts` cases for `products.cachedOffers({productId})` rejecting unknown IDs and returning fresh in-stock exact offers without provider calls. Verify failure with `pnpm exec vitest run tests/routers-guards.test.ts`.
- [ ] Expose the existing `recentOffers` lookup from `server/web-discovery.ts` through a rate-limited catalog-only query in `server/routers/products.ts`. Return `SearchOffer[]`. Add a cache-only wrapper in `lib/price-source.ts` and use the desktop tRPC client for desktop.
- [ ] Add `tests/grouped-search-hook.test.tsx` asserting `expect(loadOffers).toHaveBeenCalledTimes(1)` after opening, closing and reopening one card. Resolve a deferred previous search and assert its offers are absent. Run the file and confirm failure.
- [ ] Implement `useGroupedSearch` in `hooks/use-grouped-search.ts` with query-keyed state, lazy `expand(productId:string)`, independent source statuses, retries and per-listing quote edits. Retain eBay debounce, explicit web search and RRR code checks. Reuse fresh local records. Run both test files to green.

### Task 3: Mobile and web

- [ ] Extend `tests/discover-search-integration.test.tsx` to submit the Volvo example, keep the search box, show fitment warnings and ensure `expect(webFetch).not.toHaveBeenCalled()` until tapped. Test expanding one grouped model, a blocked source, quote retention and tracking. Run the file and confirm failure.
- [ ] Bind `app/search.tsx` to the shared groups. Use `components/search/product-group.tsx` for expansion and extract reusable seller rows from the eBay, RRR and web components. Keep the used-parts form as an editor, inline refinements and existing tracking callbacks. Preserve blank browsing, label catalog-only filters and retain external links.
- [ ] Run the integration tests and `pnpm build:web --clear`, then `pnpm e2e:smoke`. Verify the 320px layout, complete model text, seller actions and Android emulator tracking.

### Task 4: Desktop and final checks

- [ ] Add `desktop/tests/grouped-search.test.tsx` for the shared cases, including `expect(screen.getAllByText('36011726')).toHaveLength(1)` for a collapsed group and separate seller actions after expansion. Run `pnpm --filter desktop test` to see the missing behavior.
- [ ] Bind `desktop/src/pages/Search.tsx` and `desktop/src/components/search/ProductGroup.tsx` to the shared hook. Reuse `UsedParts.tsx` review, confirmation and manual tracking actions. Verify desktop width, keyboard expansion, quote retention and fallback behavior.
- [ ] Run `pnpm check`, `pnpm check:desktop`, `pnpm lint`, `pnpm test`, `pnpm --filter desktop test` and `git diff --check`. Report skips, live provider limitations and simulated checks separately. Keep changes local.
