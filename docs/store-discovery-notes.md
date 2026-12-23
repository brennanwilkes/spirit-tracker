# New-store discovery notes

> Moved verbatim from the root `CLAUDE.md` on 2026-10-14 to keep that file small. CLAUDE.md keeps a condensed summary and a pointer here. Section cross-references (§"…") refer to the old CLAUDE.md layout; most of those sections now live in docs/ files named in CLAUDE.md.

## New-store discovery (research closed 2026-10-10)

Four rounds of multi-agent research (2026-10-09/10) measured ~180 untracked BC/AB catalogs. What's left is owner
decisions, implementation and a few multi-day rechecks. **`STORE_HUNT_HANDOFF.md`** (repo root) is the decision
document: ranked candidates by adapter cost, pending owner calls, rechecks due, blocked stores. Working data lives in
`audit/store_hunt/` (gitignored); `round4-strict-counts.md` holds the authoritative counts.
Durable facts:
- **Bar = ≥ ~50 in-stock whisky+rum+gin DISTINCT products** (owner ruling 2026-10-10: a product's sizes count once;
  minis, packs, liqueurs, RTDs and fee/deposit rows don't count). Raw listing counts run ~1.34× high. The hunt's
  raw fetch matched the tracker's live counts within 0–1% on 11 tracked stores, so the gap is definitional.
- Every Barnet shop can be listed by number: `barnetnetwork.com/api/shop/<N>/products` (ids 1–2,499, all crawled).
  `available_for_sale` is a per-store sales switch, separate from `on_hand` (LightHouse Bay: stock on hand, switch off).
- Each gulp.tech client has its own GraphQL host with the same schema as `legacyliquor.js`. Some gulp feeds are
  frozen (0 quantity changes overnight), so verify movement before adding one.
- **Gulp facts (2026-11-06):**
  - Gulp `price` is PRE-TAX (it equals Barnet `net_price` for the same store; cart taxes are added on top).
  - The API returns only quantity > 0 rows, so "100% in stock" is normal, not a frozen-feed sign.
  - Ids are MongoDB ObjectIds: `int(id[:8], 16)` = creation time in unix seconds.
  - PRODUCT ids are re-created on every sync, so the newest product id dates the last sync.
  - VARIANT ids are mostly stable, so they date a product's arrival (noisy: single variants are occasionally re-made).
- Platform creation dates are the staleness evidence (owner 2026-11-06: three quiet weeks is not death; stale = no
  product added in ~a year, or a provably frozen feed): Woo `date_created`, iOrders `created_at`, gulp variant ids.
  Barnet has no dates; there, zero `on_hand` change over weeks on BEER rows means the feed isn't syncing. BCL
  "first listed" dates are NOT a new-release signal (BCL re-lists old products).
- Lightspeed C-series (`/collection/?format=json`) ignores `?page=N` and silently returns page 1. Page with
  `/collection/page<N>.html?format=json&limit=100`, up to `collection.pages`.
- Dropped candidates and how to re-check each: `docs/dropped-stores.md`.
- AB is enumerable via Liquor Connect: AGLC licensees, which stores stock a SKU, and `AgentName` (importer) per
  product. BC has no equivalent.
- An all-"available" Shopify/Woo catalog proves nothing; diff it over days. Shopify `updated_at` is often bulk-stamped.
- BottleCapps tenants sit behind DataDome; scripted hits from the home IP get captcha-walled. Wine-Searcher is
  PerimeterX-walled.
- **Barnet ids keep growing: re-probe above the highest known id.** 2026-12-22 found five shops added since the
  October sweep (highest then: 774): 776 Costless Liquor (Prince George), 777 Whistler Liquor Store, 778 Metrotown
  Liquor (Burnaby), 779 Cask & Barrel (West Kelowna; best candidate, many old / rare bottles), 780 Alberni Liquor
  Store. None is onboarded yet. Ids 781-859 returned nothing.
- **Dusty hunt (2026-12-22, `audit/dusty-2026-12-22/`, local):** `score.py` ranks saved catalogs by discontinued
  expressions still in stock. Untracked Barnet shops 329, 393, 412, 418, 458, 488 and 643 had 0 quantity changes from
  2026-10 to 2026-12-22, beer included: dead feeds. Viti (29) is dead too; its few changes are rows toggling to null.
- **Delisted-code scan finds dusties (2026-12-22):** Liquor Connect marks delisted SKUs (`IsDeleted`), so an in-stock bottle whose code is
  on neither the live Alberta list nor live BCL is probably old or rare. John B and Sierra Springs rank first and second by it. Certificate logs (crt.sh)
  list a platform's subdomains, but wildcard certificates hide Barnet and Cornervine shops. Scripts and results:
  `docs/dusty-store-hunt.md` §"Search methods".
- **Four sources that found stores after every sweep looked finished (2026-12-22):** Overture Maps places (S3 parquet via duckdb), the Common
  Crawl URL index (`url_surtkey` range, one request at a time or it answers 403), unlinked shop subdomains (`shop.cellardoorwine.ca`,
  `<town>.kingliquor.ca`), and Barnet ids the crawl had skipped. A walled store can have an open Barnet twin (Sherbrooke, shops 714 and 753).
- **Barnet sometimes serves filler stock (2026-12-22):** whole 15-row pages with `on_hand: 100` and `available_for_sale: true`, sold-out rows included.
  `src/utils/barnet.js::fetchBarnetPage` re-requests such a page, then fails the category (guard added 2026-12-22). Evidence: `docs/dusty-store-hunt.md` "Barnet filler counts".
- **DNS shows a store's platform without visiting it (2026-12-22):** Barnet custom hosts resolve to 192.99.16.213, CityHive to
  `hosting.cityhive.app`, Shopify to `myshopify.com`. Works for walled stores too; script `audit/dusty-2026-12-22/dnsfp/run.py`.
- **Some Barnet web shops hide low stock (2026-12-23).** The feed never returns rows at `on_hand` 1 or 2, so last bottles, which is where old and
  rare stock sits, are invisible and a shop can look mainstream when it is not. Test: count rows by `on_hand`; a real shop has about as many at 1-2 as
  at 3-4. Cut-off at 3: ARC 630, 631, 645, 646, 754; tracked Cook St (404) and Cheers (132); untracked Whistler (777), Alberni (780), Riverside (412),
  Four Seasons (573), Sidney (488). Cut-off at 2: tracked Twisted Spirits (634). Only ARC publishes its full stock elsewhere (`src/utils/arc_finder.js`).
