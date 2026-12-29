# Automatic search expansion

## Approaches

The user chose expansion on submit over expansion only when fewer than three results arrive. This can find better listings even when the original wording works. It costs more marketplace requests. Keep the existing lightweight typing search, and reuse it when submitted.

## Behavior

On mobile, web and desktop, keep the original results visible and progressively merge up to three deterministic eBay alternatives. For Volvo ERAD, retain the vehicle and qualifiers while trying electric rear axle drive, rear electric motor and rear drive unit. Keep the original wording editable, offer individual refinements and identify the source query. Deduplicate by item ID, preserve original relevance, label possible matches and warn that fitment is unverified. Never invent OEM codes or send broad searches to RRR. Keep exact identifiers intact. Include clearly identified refurbished options separately from used listings for unqualified vehicle submissions, and respect explicit condition requests. Preserve used-only behavior for the used-parts form and exact OEM searches. Stop expansion on blocking or throttling. Ignore late results. Never run Brave or a paid provider automatically.

For networking queries, interpret low-price language as a preference. Match port speed and count together, including equivalent 10GbE wording, without confusing uplinks with access ports. Use the existing catalog across brands. For submitted price-sensitive queries, compare a bounded set of matching models using recent cached distributor prices and the existing saved destination, forwarding, tax and FX rules. Show when a price or shipping cost is missing. Never declare a cheapest delivered choice without comparable evidence. Preserve manual sorting, tracking and browser links.

## Checks

Test submit versus typing, changed queries, duplicate sellers, unavailable sources, condition filters, exact codes, port mismatches, missing costs and currency conversion. Run both test suites, type checks, lint, browser and emulator checks. Keep changes local and provider configuration unchanged.
