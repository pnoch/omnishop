# Automatic search expansion implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Expand submitted searches and compare relevant cached offers without triggering paid requests.

**Architecture:** Share deterministic query rules and condition filtering. Extend the existing grouped search hook with a cancellable, sequential expansion pass and bounded cache reads.

**Tech Stack:** TypeScript, React Native, React, tRPC, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-search-expansion-design.md`

## Global constraints

At most three alternate eBay requests after submission. Preserve original results, used-only form and code searches, editable refinements, tracking identity and explicit Brave action. No deployment or provider activation.

## Review focus

- Exact codes and other vehicle makes must not receive Volvo aliases.
- Loading a later query must invalidate earlier results.
- An unavailable market should not hide successful listings.
- Missing shipping must not win a delivered comparison.
- A 10G uplink cannot satisfy a 24-port 10G request.

### Task 1: Query and condition rules

- [ ] Add failing `tests/search-expansion.test.ts` cases for `expect(searchCatalog('Cheap 24-port 10G switch delivered to Thailand').map(p=>p.id)).toEqual(['mikrotik-crs326-24s'])`, strict conditions, OEM codes, variants and eBay cache boundaries. Run `pnpm exec vitest run tests/search-expansion.test.ts` before and after implementation.
- [ ] Extend `shared/src/shopping-query.ts`, `shared/src/catalog.ts`, `shared/ebay-search.ts`, `lib/grouped-search.ts`, `server/ebay-search.ts`, `server/routers/products.ts` and `lib/server-marketplace.ts` with shared expansion terms and allowlisted condition modes. Use explicit seller metadata only.

### Task 2: Progressive search and comparison

- [ ] Add failing `tests/search-expansion-hook.test.tsx` scenarios for `expect(ebay).toHaveBeenCalledTimes(4)` after ERAD submission, stale responses, blocked sources, missing prices and paid call isolation.
- [ ] Extend `hooks/use-grouped-search.ts` and `lib/grouped-search.ts` with sequential enrichment, query provenance and up to five cache-only catalog reads. Use existing delivery comparison and explicit manual sort override. Run `pnpm exec vitest run tests/search-expansion*` to green.

### Task 3: Both client interfaces

- [ ] Test rendered source wording and condition labels in `tests/discover-search-integration.test.tsx` and `desktop/tests/grouped-search.test.tsx`. Verify the new behavior fails before editing the components.
- [ ] Connect `app/search.tsx`, `components/search/product-group.tsx`, `hooks/use-manual-add-sheet.ts`, `desktop/src/pages/Search.tsx` and `desktop/src/components/search/ProductGroup.tsx`. Preserve the actual listing condition on save.
- [ ] Run `pnpm check`, `pnpm check:desktop`, `pnpm lint`, `pnpm test`, `pnpm --filter desktop test`, web smoke, desktop and Android builds and exercise submitted searches. Report provider limitations separately.
