# Retailer recovery implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Recover verified UK and Australian offers and maintain product identity in three follow-ups.

**Architecture:** Use the existing distributor registry and same-origin detail fetch. Parse query preferences once and use the same route filter for summaries and catalog ordering.

**Tech Stack:** TypeScript, Cheerio, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-retailer-recovery-design.md`

## Global constraints

One exact DuxTel product link at most. No new paid requests, scraping on typing, invented shipping or deployment. Keep manual sorting and existing throttle and block handling.

## Review focus

- LinITX near variants and accessories must not supply the requested price.
- DuxTel must reject off-site links, mismatched detail and conflicting rows.
- A quantity discount must not become the unit price.
- A cheaper direct route must not win a via Singapore request.
- Missing, stale or unknown stock must not win a cheapest-in-stock comparison.

### Task 1: Recover distributor evidence

- [ ] Write `tests/scrapers/retailer-recovery.test.ts`. Assert `buildSearchUrl('CRS326-24S+2Q+RM')` ends in `keywords=CRS326`, reject variants, and verify the exact DuxTel link, AUD 1035 single price and stock, missing evidence, hostile links and conflicting detail.
- [ ] Run `pnpm exec vitest run tests/scrapers/retailer-recovery.test.ts` and observe failure.
- [ ] Modify `lib/scrapers/linitx.ts` and `lib/scrapers/duxtel.ts` using `DistributorParser.buildSearchUrl`, `resolveProductUrl(html,model)` and `parsePrice(html,model,url)`. Replay the live pages and run the scraper suite to green.

### Task 2: Preserve comparison preferences

- [ ] Add `tests/retailer-followups.test.ts` for cases 11, 12 and 15. Assert catalog counts 4, 1 and 4; direct quotes never substitute for SG; incomplete or stale offers never rank first.
- [ ] Run `pnpm exec vitest run tests/retailer-followups.test.ts` to observe failure.
- [ ] Update `shared/src/shopping-query.ts`, `lib/grouped-search.ts`, `lib/search-offers.ts`, `hooks/use-grouped-search.ts` and both product group components. Use `comparisonSettings` to carry route constraints to `compareSearchOffers`. Run focused tests to green.

### Task 3: Verify and report

- [ ] Replay all 15 scenarios against the baseline and write a dated comparison in `dist/`. Verify catalog, source and delivery evidence separately.
- [ ] Run `pnpm check`, `pnpm check:desktop`, `pnpm lint`, `pnpm test`, `pnpm --filter desktop test`, both client builds, Android and web smoke checks. Review changes and commit on the local branch.
