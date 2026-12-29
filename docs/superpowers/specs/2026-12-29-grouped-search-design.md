# Group shopping results by product

## Goal and scope

Let a shopper search once, identify the right product and compare sellers without visiting separate catalog, eBay, RRR and web sections. Use one results list on mobile, web and desktop. Keep browsing with a blank query, manual entry, tags, tracking, external store links and existing discovery controls. This change covers search and comparison. Saved-search monitoring, new paid services, automatic fitment lookup, changes to navigation and deployment are separate work.

## Approaches

The shopper chose one expandable card per product. This keeps popular models from crowding other products off a phone screen and makes delivery costs easier to compare. A flat list of seller offers makes condition visible immediately but repeats product details. Separate source sections preserve the existing layouts but force shoppers to compare across screens.

## Proposed interaction

Keep the search box visible. Show editable vehicle, OEM, budget and destination details when recognized. Submitting a vehicle or OEM query stays in the results view. Keep the used-parts form as an optional editor. Preserve recent searches, catalog sorting and filters, and label filters that apply only to catalog entries. Keep alternate ERAD names as one-tap refinements. Apply the used-parts rules to marketplace requests for automotive searches.

Show exact matches first, then relevant catalog products and possible matches. Each card shows the full model or manufacturer code when known, condition, offer count and best available price with its basis. A catalog product with no offers still opens and can be tracked. Expand to see seller, country if known, source, original price and currency, time of stock check if known, shipping and estimate details. Retain existing seller links and tracking rules, including manual RRR tracking and eBay currency confirmation. Collapse without losing edits. Use separate, clearly labeled rows for uncertain listings and unverified web links. Never show a lowest-price claim for these rows.

## Proposed matching and ranking rules

Use shared TypeScript logic across platforms. Group catalog and distributor records by catalog ID. Group automotive listings by explicit manufacturer number within the same make when known. Compare identifiers case-insensitively after trimming whitespace, preserving punctuation, leading zeroes and variant suffixes. Keep incompatible brands and distinct conditions apart. Seller titles, donor details, visible markings, a query echo and similar wording alone cannot establish identity. eBay currently supplies titles without structured model IDs, so those offers stay individually labeled possible matches unless stronger evidence is available. Deduplicate by source and listing ID, or identical canonical URL, never by title alone. A code match never guarantees vehicle fitment.

Within each group rank complete in-stock estimates for the same destination and currency first. Use the existing FX, shipping, tax, forwarding and parcel settings. Show route, saved destination and whether imports were estimated. If a requested destination differs from the saved one or cannot be resolved, withhold delivered ranking and offer a destination correction. Keep manual RRR costs scoped to the query and listing. Show item-only prices separately in converted price order when possible. Preserve unknown shipping, restricted delivery and explicit free delivery as distinct states. Never infer shipping rates from eBay text, stock from a snippet or a verified budget match from a partial total.

## Data flow and safeguards

### Defaults proposed after review

- Show fresh offers already available locally or returned for this query. On first expansion of a catalog card, request recent distributor snapshots for that product through a bounded cache-only lookup independent of Brave. Never trigger a scrape for every visible result. If there are no fresh prices, say so and keep the existing product detail and tracking actions available.
- Treat a budget as a comparison aid. Label complete delivered estimates as within or over budget only when the currency is clear and conversion is available. Respect strict limits such as “under” versus inclusive “up to.” Keep over-budget offers visible and leave the ranking unchanged. For ambiguous currencies or incomplete costs show “Budget unconfirmed.”
- Only structured make evidence can establish a make. Group identical explicit manufacturer numbers with unknown make together under “Make unconfirmed,” separately from known makes. Never infer make from a donor title or the search query. Preserve the fitment warning on every automotive group.

Reuse current endpoints and guards. Render local matches immediately and merge independent source responses into stable groups. Use the existing eBay debounce and used-condition filters. Request RRR only on submitted exact codes; offer an external RRR link for vehicle searches. Keep Brave behind an explicit action, with existing spending limits and browser fallbacks. Preserve source-specific retries and cooldowns. A failed source should not clear other results. Ignore responses for superseded searches, reset query-specific edits on query changes and show an empty state only once enabled sources settle. No new provider credentials, persistent data or production changes.

## Acceptance checks

- An exact CRS326-24S+2Q+RM query produces one catalog card with matching distributor offers. CRS326-24G-2S+RM stays separate. A cheaper incomplete offer never wins the delivered ranking.
- An OEM 36011726 query groups matching manufacturer records and preserves individual seller actions. A donor marking alone stays separate. The 2017 Volvo XC90 ERAD example keeps editable details and alternative names without claiming fitment.
- Simulate a late response, blocked marketplace, missing FX, disabled Brave and conflicting shipping destination. Verify usable results and no automatic paid calls.
- Test shared ranking and both client integrations, run type checks, lint and both test suites, verify browser layout at 320px and desktop width, and drive Android search and tracking. Distinguish simulated results from live provider checks.

The builder can choose component boundaries, state management within the existing React stack, copy, spacing and test fixtures. Keep existing accessibility, privacy and phone layout conventions.
