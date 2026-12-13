# OmniShop — Design Document

**Last verified against the app:** 2026-12-11 · **Version:** `5.32.69`

**Scope:** product and interface design. Runtime state, open blockers and the
release procedure live in [`HANDOVER.md`](HANDOVER.md); engineering rules live
in [`AGENTS.md`](AGENTS.md). Feature design records live under
[`docs/superpowers/specs/`](docs/superpowers/specs/).

---

## 1. Product

OmniShop is a stock-and-price radar for people who buy networking and
electronics gear across borders. It answers three questions without opening a
dozen distributor tabs:

1. **Can I buy it now?**
2. **Who has the best orderable price?**
3. **What will it actually cost landed at my address?**

What it covers today:

- **33 distributors** across North America, Europe, Asia-Pacific, the Middle
  East and Africa. **28 have live parsers**; **5** are health/status-only.
- A curated catalog of **42 products** plus live distributor search.
- Local-first storage; an optional account adds cross-device sync, shared
  watchlists and server-side alert delivery.
- Mobile and web from one Expo codebase, plus a Tauri desktop companion with
  parity for the day-to-day screens.

### Design principles

- **Orderability first.** A price that cannot be bought is never presented as
  the best price.
- **Calm density.** Show the numbers that decide a purchase; hide the rest
  behind one deliberate tap.
- **One product, four surfaces.** Share logic and tokens, not layout.
- **Never miss a restock.** Alerts are the core promise, not an add-on.
- **Accessible by default.** Contrast, labels, target sizes and reduced motion
  are release gates, not polish.

### Not live yet

Pro/paid plans and payments are **not** enabled. The pricing and entitlement
surfaces exist behind the scenes but stay off until the free app is signed off.

---

## 2. Brand and design system

The canonical tokens are in [`theme.config.js`](theme.config.js); the app reads
them through `lib/_core/theme.ts`. Text/icon variants are tuned for WCAG AA on
each scheme background, while base tokens stay as fills.

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `primary` | `#0F52BA` | `#3572C6` | Primary actions, selection |
| `primaryText` | `#0F52BA` | `#7FB0F5` | Links, emphasis on background |
| `success` | `#00C896` | `#00C896` | In-stock fills |
| `successText` | `#047857` | `#00C896` | “In stock” text |
| `warning` | `#F59E0B` | `#FBBF24` | Back-order fills |
| `warningText` | `#B45309` | `#FBBF24` | Back-order text |
| `error` | `#EF4444` | `#F87171` | Out-of-stock fills |
| `errorText` | `#B91C1C` | `#F87171` | Errors, destructive text |
| `background` | `#F8FAFC` | `#0A0E1A` | Screen background |
| `surface` | `#FFFFFF` | `#131929` | Cards and sheets |
| `foreground` | `#0F172A` | `#F1F5F9` | Primary text |
| `muted` | `#64748B` | `#94A3B8` | Secondary text |
| `border` | `#E2E8F0` | `#1E2D4A` | Dividers and card edges |

**Type:** system font stack (SF Pro / Roboto); no decorative faces.

- Body 13–16 px, screen titles 20–24 px.
- **11 px is the label floor.** Nothing smaller ships.
- Numbers use tabular figures where prices align in columns.

**Spacing:** 4 / 8 / 12 / 16 / 24 / 32.
**Radius:** 8 / 12 / 16 / 20 / pill.

**Layout:**

- Minimum supported width **320 px**; the primary “Check” label must remain
  visible there.
- Tablet/web content is centred at a **720 px** maximum measure.
- At **≥960 px web**, the bottom tab bar becomes a left sidebar.
- Interactive targets are at least **44 px**; every switch carries `hitSlop`.

**Motion:** haptics on tab selection and primary actions; honour reduced-motion
settings. Motion explains a state change; it does not decorate idle screens.

---

## 3. Navigation

| Surface | Navigation |
| --- | --- |
| Phone | Bottom tabs: **Home · Discover · Watchlist · Drops · Alerts**. Rates and Settings are hidden from the bar; both are reached from the profile (“You”) screen. |
| Web ≥960 px | Left sidebar adds **Rates** and **Settings** as first-class destinations. |
| Desktop | The same routes as web, wrapped by Tauri. |

Deep links:

- `/(tabs)/settings?section=shipping` → **Ship to** (Sourcing and Plan order
  land here).
- `/w/<token>` → a shared watchlist.
- Product, compare, health and distributor routes are addressable.

Every route exports its own `RouteErrorBoundary`; a guard test enforces it.

---

## 4. Screens

### Tabs

| Route | Screen | Purpose |
| --- | --- | --- |
| `/` | **Home** | Greeting, feed of price/stock events, away summary, quick add. |
| `/discover` | **Discover** | Search the catalog and live distributors; trending and available-now sections; manual AI add; bulk import. |
| `/watchlist` | **Watchlist** | Tracked products, basket value headline, sort/filter, drop rule. |
| `/drops` | **Drops** | Price drops grouped by product: best distributor, drop amount and how many other distributors dropped. |
| `/alerts` | **Alerts** | Price alerts, restock watches, per-device delivery settings. |
| `/rates` | **Rates** | Responsive: compact list on phones, 12-currency grid on tablet/desktop; per-USD labels and history. |
| `/settings` | **Settings** | Connection, Account, Data, Notifications, Display, Ship to, Monitoring, Advanced, About. |

### Stack

| Route | Screen | Purpose |
| --- | --- | --- |
| `/product/[id]` | **Product detail** | Stock across distributors, price history, buy/alert/restock actions, availability statistics. |
| `/compare/[id]` | **Compare** | Side-by-side offers for one product. |
| `/available` | **Available now** | In-stock products across the watchlist, with Connect. |
| `/search` | **Search** | The shared search surface used by Discover. |
| `/sourcing` | **Sourcing** | Buy/sell margins, manual marketplace price, inline editing. |
| `/build-order` | **Plan order** | Cheapest orderable listing per product, grouped by distributor, landed cost. |
| `/restock-watches` | **Restock watches** | All watches, including ones whose product is in stock (cancellable). |
| `/stats` | **Statistics** | Watchlist and spend analytics. |
| `/health` · `/health/[id]` | **Distributor health** | Live parser/status diagnostics per distributor. |
| `/distributor-analysis` | **Distributor analysis** | Coverage and price positioning. |
| `/connected-marketplaces` | **Connected marketplaces** | eBay and marketplace connections. |
| `/diagnostics` | **Diagnostics** | Build, sync and device diagnostics. |
| `/privacy` | **Privacy** | Public privacy policy; deletion instructions. |
| `/welcome` · `/you` | **Welcome / You** | Onboarding and the profile hub (rates, stats, health, settings). |
| `/w/[token]` | **Shared watchlist** | Opened from a share link; viewers read, editors can update. |
| Auth routes | `oauth/callback`, `reset`, `reset-password`, `verify-email` | Sign-in and recovery. |
| `/dev/theme-lab` | **Theme lab** | Development-only token preview. |

---

## 5. Core flows

### Add a product

Discover search → product detail → **Add to watchlist**. Alternatives:

- **Manual add:** paste a URL, model number or paragraph; the server extracts
  the product and runs live price discovery.
- **Bulk import:** CSV/paste and watchlist import.
- **eBay/marketplace result:** manual price entry until production API keys
  land.

### Watchlist value

The headline is the **basket value**: for each tracked product, the cheapest
orderable offer, summed. The sum of all offers is secondary and clearly
labelled. Products with nothing in stock are excluded from the basket rather
than counted at a stale price.

### Price alerts

- An alert can be absolute (“notify at ≤ $X”) or percentage (“notify at a 10%
  drop”).
- A percentage alert captures its **baseline at creation**; it does not chase
  the price down.
- Editing a percentage alert converts it to an absolute target.
- The one watchlist drop rule for all products: **5 / 10 / 15 / 20%** over a
  **24 h or 7 d** window, evaluated on the best in-stock price.

### Restock watches

“Watch for restock” is hidden when the product is in stock. An existing watch
stays visible while in stock so it can be cancelled. Delivery respects quiet
hours and the per-device notification config.

### Sourcing and Plan order

- Buy and sell prices with margin; marketplace prices can be entered manually.
- **Landed cost** uses the configured ship-to country and tax mode, including
  shipping and FX.
- Plan order groups the cheapest orderable offer per product by distributor;
  Sourcing and Plan order deep-link to **Ship to**, not Display.

### Account and data

- Signed out: AsyncStorage/IndexedDB is the source of truth.
- Signed in: sync with last-write-wins and tombstones. The three listing-merge
  rules are intentionally distinct — see `AGENTS.md`.
- Account deletion clears device push logs and data; the public deletion URL is
  documented in the privacy policy and Play data-safety answers.

### Background refresh

Android can run a foreground service (with a persistent notification) to keep
prices fresh. The setting is explicit, and a rejected foreground start is
caught rather than killing the app.

---

## 6. Components and states

| Component | Contract |
| --- | --- |
| **Product card** | Thumbnail, name/model, best orderable price, stock badge, distributor count, buy CTA, alert action. |
| **Watchlist summary** | Basket headline first; all-offers sum secondary; per-product contribution. |
| **Stock badge** | Green **In stock**; amber **Back order** + expected date; red **Out of stock**; gray **Unknown**. |
| **Distributor listing** | Price, shipping, landed cost, stock, last checked, open-in-browser. |
| **Availability card** | In-stock rate, last seen, typical restock cadence, scarcity label. |
| **Alert row** | Target/baseline, window, current price, pause/delete. |

State rules:

- Every screen has **loading**, **empty** and **error-with-retry** states.
- Empty states explain the next action; they do not just say “No data”.
- Images that fail to load leave a **56 px** bar, not a collapsing card.
- Offline is a visible banner, not a silent stale screen.

---

## 7. Distributor coverage

- **33 distributors** in `shared/src/distributors.ts` (the source of truth).
- **28 live parsers** registered in `lib/scrapers/registry.ts`; **5** sources
  are tracked for health/status without a parser.
- Marketplaces: eBay, Shopee TH, Lazada TH. eBay runs on the sandbox/local
  path until production keys clear Partner Network review.
- Regions: North America, Europe, Asia-Pacific, Middle East, Africa.

Do not enumerate the distributor list here; add or remove a source in the
registry and the UI follows.

---

## 8. Platform notes

- **Mobile/web:** Expo Router. Web is served same-origin with the API.
- **Desktop:** Tauri + Vite + React, sharing `lib/`, `shared/` and storage.
  Expo imports are stubbed in the desktop graph.
- **Images:** content-addressed thumbnails at
  `/api/thumb/<id>/<w>.webp?v=<hash>`; encoded once, served immutable with
  ETag/304.
- **Notifications:** local notifications work signed out; remote push uses Expo
  over the GMS-free build. FCM credentials are still pending.
- **Accessibility gates:** layout at 28 routes × 4 widths, contrast 7 × 2,
  44 px switch targets, 11 px label floor. CI fails on regressions.

---

## 9. Open design questions

These are judgement calls, deliberately not defects:

1. Merge **Search** and **Discover** into one browse/add surface?
2. Replace the 12-currency **Rates** grid with a compact list?
4. Where does **Pro** enter after launch: paywall on alerts, sourcing, or a
   separate plans screen?

Record the chosen direction in `docs/superpowers/specs/` before building it.
