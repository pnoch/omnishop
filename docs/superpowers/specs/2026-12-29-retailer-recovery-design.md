# Recover missing seller offers and preserve follow-up searches

## Approaches

The user chose to recover existing UK and Australian offers first. Adding new retailers would cover more countries, but the baseline found two confirmed in-stock listings that current parsers miss. Fixing follow-up wording alone would recover model results without those prices.

## Scope

Use existing distributor refresh and cache paths. For LinITX, use a family lookup for affected model codes and accept only the exact variant, preserving plus signs and suffixes. For DuxTel, follow at most one exact product link on the expected merchant host and verify product code, price and availability together. Reject ambiguous or conflicting evidence. Preserve stock unknown on missing detail. Respect existing rate limits, blocked responses and timeouts. No automatic scraping during typing, paid lookups, new accounts or deployment.

On mobile, web and desktop, recognize the three failed phrases when added to the current query: “under ฿20000 delivered via Singapore”, “cheapest in stock” and “sort by lowest delivered cost”. Preserve the product. Treat Singapore as a forwarding preference only. Use existing saved routes, final destination, tax and FX settings. Keep incomplete offers visible without ranking them as complete. If a requested route or seller evidence is missing, explain the gap. No new chat history or inferred vehicle compatibility.

## Verification

Test exact, near-match and blocked responses, missing shipping, stale prices, unknown stock and currency conversion. Replay the 15 baseline cases and recheck public seller pages where accessible. Record live evidence separately from fixture tests. Run both test suites, type checks, lint and client checks. Keep the work on a local branch.
