# OmniShop shopping redesign

## Intent and approaches

Shoppers should recognize a product by its photo, check what it costs to receive, and save it without learning separate marketplace workflows. The user selected Home and Search in the clickable OmniShop prototype, then selected all clients together over a mobile/web rollout first or a Home and Search only release. The wider rollout costs a second implementation of layouts and tests, but keeps the core journeys consistent across Expo Android, iOS, web and Tauri desktop.

## Scope

Use `dist/OmniShop-Home-Search.html` as the visual reference. Reproduce its hierarchy using existing theme colors, accessible text, high contrast, rounded search and filter controls, generous image areas, soft surfaces, clear price emphasis and light/dark modes. Keep the OmniShop brand. The following implementation choices are proposed defaults.

### Navigation and Home

- Narrow screens: floating bottom dock with labeled Home, Browse, Saved and Alerts and a separate search shortcut. Browse opens Discover, search opens focused search. Preserve notification badges, safe areas and end-of-list clearance. Keep Drops accessible from Deals, Settings from the header and Rates via Settings. Preserve routes, deep links and back behavior. Wide web and Tauri keep sidebar navigation, keyboard shortcuts and visible Settings, Rates and Drops.
- Home: prominent search, For you, Deals, Recent and Saved. Use actual saved items and verified changes where available. Feature a recent price drop or a catalog discovery card without a discount. Show recently viewed products and image-led suggestions. New users get a working discovery experience with no prefilled watchlist. Retain access to activity, monitoring warnings, stats, rearming, notifications and refresh.
- Keep up to 12 recently viewed product IDs per local profile, most recent first. Record on detail open, resolve against available products, skip missing IDs, clear with local data, never sync or transmit browsing history. Reuse existing history where available. No additional account or service.

### Search and comparison

- Apply the full search layout to Expo Discover and Add Product using their shared screen, and to Tauri's Search page. Preserve each route's purpose. Tauri's keyboard quick search stays compact, with matching visual treatment and a way to continue the query on the full Search page.
- One editable search field, compact relevant filters, shipping destination and display currency controls linked to existing settings. Preserve saved preferences, direct and forwarding comparisons, budgets, explicit web search, used-parts editing, manual import, tracking and source recovery. Never activate a paid provider for the redesign.
- Use two columns for catalog cards on typical phones, one for exact single matches or when needed for legibility, more on wide screens. Keep noncatalog rows and seller comparisons full width. Use available product images with category fallbacks. Use existing cache policy and avoid fetching the whole catalog on entry. Include brand, model, available price basis, save action and comparison. Open seller offers on tap, using a full-width expansion or sheet appropriate to the screen. Never count unavailable sellers or present an unknown delivered cost as complete. Keep accessories distinct and uncertain matches separate. No copied ratings, fake discounts, example offers or invented inventory.
- Hearts add to the existing watchlist. For saved items, open the saved product and use existing removal safeguards. Preserve tags and sync. Search on a fresh install must not require authentication.

### Other screens

- Product detail: photo and model first, then offer summary, watch and alert actions, seller comparison, history and advanced tools. Preserve model, provenance, currency, taxes, chart controls and manual quotes.
- Watchlist: label the entry Saved, retain familiar watchlist wording in context, put saved products ahead of secondary controls, emphasize image, price and status. Preserve tags, filters, sorting, sharing, refresh, removal and undo.
- Alerts: clear switch between alerts and reminders, visible status and actions with consistent product rows. Preserve creation, editing, history, rearm and restock workflows.
- Settings: group account, shopping and delivery, notifications, appearance and advanced options with compact accessible navigation. Keep every existing control reachable, including hidden-tab destinations and data safety actions. Preserve links to specific settings and avoid resetting edits when switching groups.

## Boundaries and verification

No new checkout, cart, assistant, shipment tracking, provider credentials, paid calls, schema changes, rebranding, release version changes, push, deployment or publishing. Other tools such as sourcing and order planning retain their functional layouts. Keep work local based on `retailer-recovery` so the latest verified prices are preserved. Component factoring, exact spacing, breakpoint choices and test fixtures are left to the implementer.

At default text size, show the search bar immediately on Home and the first saved item's name, price or missing-price status, and stock on Watchlist without scrolling at 320 × 640 and 375 × 750. Keep the current comparison and its inputs when changing shopping preferences. Ensure the final action scrolls clear of the dock.

Verify new and returning users, empty and unavailable states, seller expansion, saving and removing, price and forwarding labels, settings access, alerts and reminders. Exercise narrow phones starting at 320px, tablet and desktop widths, both themes, keyboard navigation and safe areas. Run both TypeScript checks, lint, root and desktop tests, web and desktop builds, browser smoke and layout checks and Android emulator verification. Distinguish browser-tested desktop UI from native Tauri and identify any platform checks unavailable locally. Supply before/after evidence and note remaining gaps.
