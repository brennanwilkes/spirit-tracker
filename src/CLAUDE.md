# Tracker / Scraper (`src/`)

Node.js web scraper. CommonJS throughout. No dependencies beyond Node.js 18+ stdlib + global `fetch`.

## Entry Point

`src/main.js` — exports `main()` and is called by `bin/tracker.js`. Handles CLI arg parsing, config, HTTP client creation, store filtering, and final report writing.

## Store Adapter Pattern

Each store is a file in `src/stores/` that exports a plain object with:

```js
{
  key: "storename",          // used for --stores filter and DB file naming
  name: "Display Name",
  host: "example.com",
  categories: [
    { key: "whisky", label: "Whisky", url: "https://..." },
    ...
  ],
  // async function — the main scrape function for one category
  scanCategory: async (category, config, logger, http) => [ ...items ]
}
```

`src/stores/index.js` exports `createStores()` which instantiates all 112 adapters.

## Tudor House multi-size variants (`src/stores/tudor.js`)

One Tudor product page can expose several sizes via a `<select>`, each a GQL variant
with its **own real CSPC SKU, price, and `shortName`** (e.g. `"375ML"`). The bulk
`products` listing query carries `shortName`/`fullName` per variant, so size + price +
SKU come for free — **no detail fetch needed** for multi-size products.

- `tudorItemsFromProduct()` returns an **array**: one listing per in-stock variant for
  multi-variant products (`variants.length >= 2`), or a single listing (unchanged
  behavior, bare URL, name untouched) for single-variant products.
- Multi-size listings get a stable discriminator URL `…/<slug>?variant=<rawSku>` (the
  page ignores the param) so the two sizes are distinct keys in the URL-keyed merge.
  Single-size listings keep the bare URL — no identity churn.
- Multi-size names = `stripSizeTokens(baseName) + " " + shortName` (strips any size
  already baked into the name, e.g. `BALLANTINES 750ML` → `BALLANTINES`, then appends
  the variant's authoritative size).
- For multi (`it._multi`), GQL per-variant SKU/price/size are **authoritative**;
  `tudorRepairItem` never overrides them from the shared HTML page (which only shows
  one size) — it only fills a missing image via budgeted `productsBySku`.
- **Re-SKU / size-drop handling:** if a single-size product's tracked CSPC no longer
  matches any live variant (e.g. it dropped from two sizes to one and the old size was
  delisted), the scanner routes the live listing through a fresh `?variant=<sku>` URL so
  the stale bare-URL record retires and the correct SKU takes over. This is necessary
  because `merge.js`'s same-URL `pickBetterSku` keeps the existing value on a
  CSPC-vs-CSPC tie — so a scanner-only SKU swap can't win; the URL must change. Only
  fires for the handful of re-SKU'd singles (verified: no churn on clean singles).
- **Why it changed (2026-06-07):** the old code emitted ONE listing per product and
  `tudorPickVariant` flipped between sizes run-to-run (e.g. when the 750ML sold out it
  fell back to the in-stock 375ML), so a single listing's price bounced and registered
  as a huge fake "sale %". Per-variant emission fixes this at the root. Cutover means
  old single-listing records for these products go OOS once and the split listings
  appear fresh (the larger size keeps history via merge's skuKey-rematch); their stale
  `data/sku_links.json` entries were bulk-removed for manual relinking.

## Everything Wine and Sherbrooke (dropped 2026-12-18)

Both are Cloudflare-challenged even from a residential IP, so their adapters were deleted (history, `stores.js` entries and logos kept). Re-check dates and evidence: `docs/dropped-stores.md`. Everything Wine's Magento gotchas (clamping `?p=` pagination, CSPC from the image filename, per-store stock classes) are in git history of `src/stores/everythingwine.js` and this file.

## Keg N Cork event tickets (`src/stores/kegncork.js`)

Keg N Cork sells **in-store tasting/event tickets out of its whisky category** (SMWS monthly
outturns, one-off tastings, member events). They are not bottles, and hand-hiding each new
month's batch via `data/sku_hidden.json` was endless, so `parseProductsKegNCork` drops them at
parse time via `EVENT_LISTING_RE`. Signals: a clock time (`@7 PM`, `1-4PM`), `IN PERSON`,
`EVENT`, or `OUTTURN` (which covers both the in-person tickets and the paired monthly tasting
kit). Generic multi-bottle sample packs (`RAASAY OAK SPECIES TASTING PACK`, `DRINKS BY THE DRAM
TASTING SET`, `SHINOBU TASTING PACK`) are real products and intentionally NOT matched — verified
against all 1054 Keg N Cork names ever recorded: 44 matched, all genuine events, zero false
positives. The already-recorded tickets stay in the DB (they just go `removed`) and remain hidden
by their existing `sku_hidden.json` entries.

KWM has the same problem — 11 `PE `-prefixed listings (e.g. `PE SMWS August Virtual Outturn
Tasting`) — deliberately left unfiltered for now (some `PE ` items, like the advent-calendar
sets, are real products).

## Malts & Grains non-spirits filter (`src/stores/maltsandgrains.js`, 2026-10-12)

Its "All Spirits" category is the store's whole Shopify catalog, bucketed by `product_type`,
and those types are merchandising labels: **"France" is 177 wines, "Cognac & Brandy" is brandy,
"On Sale" mixes tequila with Springbank.** `classifyMaltsProduct` now drops France and
cognac/brandy/armagnac/calvados types. For types that are not recognisably whisky or rum (On
Sale, anything new), it also drops products tagged `Tequila & Mezcal` or titled
tequila/mezcal/maguey/`NOM 1234`, unless the title also says cask/finish/barrel/edition, a whisky
word, or ends in a truncated "Ca"/"Cas". A whisky-typed product is never title-filtered: tequila-
and mezcal-cask whiskies (Smokehead Tequila Islay, Rock Island Mezcal) name the agave. Owner rule:
**better to scrape a non-spirit than to miss a whisky.** Untagged tequilas with no agave word in
the title (Cultura "- 1414", Suave, Fuenteseca) still get through; hide those by hand. Measured
on the live catalog: 702 → 613 live, all 89 removals non-spirits, no category guarded.

## Windowed pagination navs under-count total pages (2026-08-11)

`extractTotalPagesFromPaginationHtml` takes the **highest page number appearing in any href**
on page 1. That is exact for WooCommerce, whose nav always ends in the last page
(`1 2 3 4 … 29 30` — verified on Gull: extracts 30, correct). It is a **floor, not a total**,
for navs that render a *sliding window* with only a "next" arrow and no last-page link.

**BigCommerce Stencil (Keg N Cork) is such a nav.** Its whisky category has 7 pages, but page 1
links only `1…6`, so extraction returned 6 and `discoverTotalPagesFast` trusted it — the
`looksTruncated` guard only distrusts `extracted <= 2`. Pages 1–6 = exactly 594 products, which
is exactly what the DB held; **page 7's 40 products were never scraped and sat permanently
`removed: true`, i.e. OUT OF STOCK in the UI.** Worse, they *flip-flopped*: an item near the
600-item boundary crosses it whenever a product is added or removed higher in the sort, so it
alternated removed/restored run to run (e.g. `FIRST EDITIONS AUCHENTOSHAN KNC CASK`, page-7
position 2, while the store page showed it in stock the whole time).

**Fix:** when extraction looks trustworthy, `discoverTotalPagesFast` now **probes page
`extracted + 1`**. MISS → the count is exact, return it (Woo's fast path is preserved; costs one
extra fetch, ~0.3 s). Products found → the nav is windowed, so the extracted count is discarded
and the normal probe + `binaryFindLastOk` path runs (correctly resolves Keg N Cork to 7 / 634
products). This is generic — any future windowed-nav store self-heals rather than silently
under-scanning.

**Diagnosing this class of bug:** compare a category's DB `live` count against a hand-scrape of
every page. An exact match to `pageSize × N` is the tell. Note `avoidMassRemoval` does NOT catch
it — losing one page of many stays well above the 60% floor.

**Not this bug** (checked at the same time, both are genuine stock signals, leave them alone):
Vessel's category URLs carry `filter.v.availability=1`, so items legitimately drop out of the
listing when Shopify marks them unavailable (its 5 pages parse to 194 = its exact live count);
ARC uses a custom API scan where `barnetItemToTracked` returns null once `on_hand` hits 0.

**ARC amendment (2026-09-04).** The above is still true — ARC's `on_hand` IS a genuine stock signal
— but ARC had a SECOND, independent pagination defect on top of it. Its Barnet API pages via
LIMIT/OFFSET and re-runs its ORDER BY per request, so rows TIED on the sort key swap between
requests: one is served on two adjacent pages while its partner is served on none. Under the old
`sortBy: "price_desc"` this cost exactly one row per affected category, every run, alternating
between the two tied items — a fake sellout + restock each time. Diagnostic signature: the pair
never both dropped, and `rowsFetched === paginator.items_count` while `duplicateRows === shortfall`.

Fixed by switching the ARC categories to `sortBy: "name_asc"` (tie-free in this catalog), plus a
completeness check that re-sweeps with a DIFFERENT sort if `rawIds.size < items_count`. Note the
skip is DETERMINISTIC, so re-sweeping the same sort order is useless. Verified live after the
change: Rum 102/102, Scotch 227/227, Whiskey 160/160, Gin 83/83, `Removed=0` in all four and no
re-sweep triggered. See root `CLAUDE.md` §"Three fake-flip-flop ROOT CAUSES fixed".

**Low-stock cut-off (2026-12-23).** The web shops of ARC Guisachan, Revelstoke, Vernon Square and Vernon 58th
hide every bottle with fewer than 3 left (no row at `on_hand` 1 or 2 in the whole feed), so "sold out" there meant "2 or
fewer". `utils/arc_finder.js` adds the hidden bottles from ARC's own per-branch stock lists
(`arcliquorstores.ca/arc-liquor-<branch>-product-finder`, `const PRODUCTS` JSON, dated "as at", refreshed by hand)
through the Barnet adapter's `extraItems` hook. Rules: the web shop wins for a bottle it lists; a bottle with 3+ on the
list that has left the web shop counts as sold down; a list older than 45 days is ignored; an unreadable page keeps the
last list bottles, saves the web data, then fails the category. List bottles can be up to one export old. Other Barnet
shops with the same cut-off: `docs/store-discovery-notes.md`.

**`highpointbws`, `newdistrict` and `vintage` are also Barnet stores and still default to
`price_desc`** (via `barnet_network.js`). **Audited 2026-09-04: all clean** — every one of their 10
categories returned `unique === paginator.items_count` with zero duplicate rows under `price_desc`
(highpointbws 240/59/70, newdistrict 74/25/49, vintage 14/25/51/16). Left on `price_desc`
deliberately; only ARC has the catalog size + price-tie density to straddle a page boundary.
Re-check the same way if one of them starts flip-flopping: sweep every page, compare unique row
ids against `paginator.items_count`, and look for `duplicateRows === shortfall`.

## Barnet platform upgrades (2026-10-17, `src/platforms/barnet_network.js`)

Detail and how to write a store/chain: `docs/writing-store-scrapers.md` §2c. Facts measured while building it:
- **API limits (measured 2026-10-20, Wave 1):** page size is fixed at 15 (~50 `limit`/`per_page`-style params ignored), `avail_for_sale=true` does not filter, and only three sorts exist (name, price_asc, price_desc; anything else falls back to name), so the re-sweep can't be avoided. Shops with no own domain (Angry Otter, Neighbourhood, Burrard, Northgate, six Wave 1b shops) go through `barnetnetwork.com/api/shop/<id>`, i.e. ONE host paced for all of them.
- **`hostIntervalMs` store field** (`src/main.js`, after `filterStoresOrThrow`): calls `http.setHostInterval` for `host` and every `locations[].host`; throws on a non-positive value or on two stores asking for different intervals on one host. Angry Otter + Neighbourhood set 500 (605-request tolerance test, all 200): 771 pages ~38 min → 10.5 min. Other stores on that host inherit 0.5 s only when they run in the same process.
- **Price = `net_price`, always (pre-tax rule, owner 2026-10-21).** `net_price` is the shop's pre-tax current price, sale included; `sale_price` / `regular_price` are tax-in at shops whose storefront shows tax-in (John B, Cheers, Hope, Select ×1.15 BC GST+PST; Silver Springs ×1.05 AB GST; the ratio follows each product's tax class), equal to net elsewhere. The storefront picks which one shoppers see via `SHOP_CONFIG.net_prices`. Before 2026-10-21 `barnetPickBestPrice` took `sale_price` on `is_sale` rows, so Silver Springs' sale items were recorded tax-in.
- **Placeholder stock pages (2026-12-22):** Barnet intermittently answers a page with every row at `on_hand: 100` / `available_for_sale: true`, sold-out rows included. Every Barnet page request goes through `utils/barnet.js::fetchBarnetPage` (three re-requests, then an error marked `fillerPage` that fails the category); a new page loop must use it and rethrow that error.
- Many shops return sold-out rows (9 of 13 Wave 1b shops); `barnetItemToTracked` drops them, so a first scrape has no `removed` rows.
- Generic buckets list scotch by distillery name with no type word (BENROMACH 10YR): the type-word pass alone missed ~25% of whisky there, so `utils/barnet_spirits.js::barnetSpiritKind` has a second, stricter-gated pass of distillery / bottler / brand names and bare age statements for any category its category tests leave undecided. Its leaks (Malibu, SoCo, Yukon Jack) are hide candidates, never filters.
- `.crs` is Federated Co-op's public brand TLD: `<loc>.<chain>.crs` hosts (Mid Island) resolve publicly and serve the shop; they are not internal names.
- `createBarnetAdapter({ itemUrl })` rewrites tracked urls for a shop whose feed points at a dead own domain (Northgate); single-shop only, because a chain's url pin is keyed to its locations' hosts.
- **`available_for_sale` was already honoured** (`utils/barnet.js::barnetIsInStock`, since the big refactor): false means stock 0 or a web-sales switch off (2 New District rows with `on_hand>0`, all of LightHouse Bay); both tracked and new stores read it identically. Measured on all 22 tracked Barnet categories: 0 listings flip.
- **Fee rows** sit in dedicated groups (`SERVICE|CHARGE FEE`, `SERVICES|SERVICES`, `DEPOSIT`, `GIFTCARD`, `UBER FEES`, `DONATIONS`, ...) and even `SPIRITS|CHARGES`; `barnetIsNonProduct` matches those fields (617 of 466k rows over ~200 shops, 0 false positives), never the name. It lives in `barnetItemToTracked`, so ARC and vintage get it too.
- **The ARC re-sweep now runs for every platform store.** It fires on real data under `name_asc` as well (Mid Island: 3 of 5 shops short by 1-5 rows, all recovered by the `price_asc` re-sweep).
- `category` is the shop's `group_name`, case-sensitive and exact; taxonomies differ per shop (see the doc). Parksville (398) and Departure Bay (402) of Mid Island collapsed from 4744 / 1442 rows (2026-10-09) to 171 / 1 (2026-10-17): a chain location can go empty without any error, and only the merged total is guarded.

## Elbow Liquor: single-bottle listings only (site rebuilt 2026-12)

Elbow Liquor moved to vinox.ca in 2026-09, then in 2026-12 to a new site back on **elbowliquor.ca**
(`/catalog/whisky?page=N`, 24 cards a page, `/product/<slug>`); vinox.ca redirects there and every old url 404s.
It is still a **case-sale** shop: most product pages say "Sold By Case Only · Units Per Case: N" beside a
per-unit price nobody can pay for one bottle (publishing it would hand Elbow fake best-price badges, false
price-drop alerts and skewed medians). Only single-bottle listings are tracked, and they are the rare ones.

- Cards carry no case size and no code, so the adapter reads the product page of every card at **$150+ per
  unit** (`MIN_PRICE`): no "Sold By Case Only" = single bottle; JSON-LD `"sku"` = the real AGLC code. Measured
  2026-12-21 on all 1,557 whisky cards: below $150 the single-bottle listings were only 3-4.5 L party bottles;
  at $150+ 52 of 282 were single-bottle (Bowmore 30/40/50, Glen Grant archive casks, Port Askaig 45, Milton 1949).
- **Whisky only**: rum and gin have no category (they sit unlabelled in the 21K-row `/catalog`).
- `hostIntervalMs: 500`: at the default 2.5 s the ~350 requests took 15.5 min; now ~4 min.
- The vinox-era codes were not AGLC codes (`008608` for Ardbeg 25, now `840031`), so the switch retired the
  31 old listings and added 52 new ones (no links existed; all exclusive).

## Co-op (`src/stores/coop.js`, 2027-01-01)

- **Each branch is its own shop on the platform with its own stock**, so `chain-*` reads all 28 (`BRANCHES`) and takes the union. Prices are identical
  everywhere (470 shared products, 0 differences), so item details are read once per product. About 3 min at `hostIntervalMs: 500`.
- **A dead or unknown shop answers HTTP 200 with no ids** and a collection whose `name` is null; a real shop with no stock still names it. `fetchCollectionIds`
  throws on the nameless one. Copy this check for any other Instacart store.
- To find shop ids: `ShopCollectionUnscoped` (postal code + coordinates) lists every shop at an address; the hash is in the page's `ssr-query-perf-data` script, URL-encoded.
- Product ids are shared between shops. Bottles without a usable barcode get a `u:` key hashed from the World of Whisky url at every shop, so links survive.
- **Co-op sells every size under one title**; the feed's `size` is added to the name when it is not 700 / 750 ml (2027-01-01). Before that the linker
  saw four identical "Crown Royal Whisky" and left them alone or joined a 1.14 L to the 750.
- **Its barcodes lack the check digit** (and UPC-A ones their leading zeros): `8068682005` = `080686820055`. `fullBarcode` rebuilds them for NEW listings only;
  older ones keep their cut-off `upc:` or `u:` key because links and favourites hang on it. Rebuilt codes agreed with the linker on 212 of 219 bottles.
- The gin collection misses real gins (Aviation, Drumshanbo, Eau Claire Parlour): `coopExtraProductIds`.

## Category Scan Flow (`src/tracker/`)

1. `run_all.js` — schedules all stores/categories with host-level serialization (never run two categories from the same host concurrently) inside a concurrency pool.
2. `category_scan.js` — for one store+category: loads old DB, calls `store.scanCategory()`, merges results, writes updated DB.
3. `db.js` — atomic JSON I/O: writes to `.tmp` file then `rename()`. DB filename: `{store}__{category}__{urlhash8}.json`.
4. `merge.js` — diffs old vs new item lists. Detects: new / updated / removed / restored / meta-changed.
5. `report.js` — renders the final human-readable summary.

## "Short HTML" vs a legitimately EMPTY API response (2026-09-04)

`src/core/http.js` rejects any body under 200 bytes as `RetryableError: Short HTML` — a good guard
for truncated/blocked HTML. But the WooCommerce Store API answers an empty or absent category with
exactly `[]` (4 bytes, HTTP 200), and the Woo adapter pulls JSON through the **text** path, so an
empty category burned 6 retries and reported as FAILED. That is why RMWSB's discontinued rum/gin
looked like a broken scraper for weeks (~140 category failures in 35 days) when the API was simply
telling the truth. It affected every Woo store, not just RMWSB.

Fixed with an **opt-in** `allowShortBody` option, passed only by
`woocommerce_store_api.js::fetchAllPagesViaApi` and Sierra Springs' own Store API scan (its American Whiskey
category held exactly 200 = 2 × perPage, so page 3 was `[]` and the category FAILED in 15 of 40 runs until
2026-10-30); every HTML-scraping caller keeps the guard.

**Woo post-id keys (2026-10-30).** For a product with an empty `sku`, `parseWooStoreProductsJson` falls back to the
WordPress post id (`id:<n>`, ≤ 6 digits zero-padded), which looks like a real BC CSPC and can collide with another
store's product. New stores pass `skuFromPostId: false` (adapter option / 3rd parse argument → `u:` key); live stores
keep the default `true` so their keys don't churn. Sierra Springs passes `false` too: its existing post-id rows keep
their keys anyway, because `merge.js` `pickBetterSku` prefers the CSPC-shaped key on a same-url match, so only new
code-less products get `u:`.

Because an empty response is now accepted rather than retried, the adapter also needs protection
against a WAF/outage answering `[]` for a populated category — that would mark everything OOS.
`guardLargeCategoryOnly` applies `avoidMassRemoval` **only when the category had
≥ `MASS_REMOVAL_GUARD_MIN_PREV` (25) live listings**. Above the floor an unexplained wipe is
refused (Liberty's ~399 whiskies suddenly returning `[]` is a glitch); at or below it the shrink is
allowed through so a genuinely discontinued category retires honestly instead of showing stale
stock forever. RMWSB rum/gin (8 live each) therefore correctly went to `active=0`, and since
`avoidMassRemoval` no-ops at zero prev-active, a future restock is still picked up automatically.

**Diagnostic tip:** when a store "fails every run", run it locally first
(`DATA_DIR=/tmp/x/db node bin/tracker.js --stores <key>`, with a copy of
`data/sku_collisions.json` at `/tmp/x/sku_collisions.json`; the tracker throws at startup without it). A residential IP rules out the
datacenter-IP theory in one step, and the real error text is usually decisive — here it was
`Short HTML bytes=4`, and `curl`ing the endpoint showed the 4 bytes were `[]`.

## Size, ABV and barcode on a row (2027-01-01)

`ml`, `abv`, `upc`: what the store states outside the title, left out when it does not say. Spread `...bottleFacts({ size, abv, upc, text })` (`src/utils/bottle_facts.js`) into the row an
adapter returns; WooCommerce and Shopify have `wooFacts` / `shopifyFacts`. Never append them to the title. `merge.js` saves them without counting a change. Stores whose list lacks them get
a reader in `src/tracker/page_facts.js` (each page once, unknowns retried after 90+ days). Compare sizes with `canonSizeMl` (700 = 750, 350 = 375). Detail: `docs/handoffs/listing-size-abv.md`.

## Mass-Removal Protection

If a scan returns fewer than 60% of the previous item count, removed items are restored from the old DB. This prevents a partial scrape (network glitch, site change) from wiping out good historical data.

`merge.js::avoidMassRemoval` compares against ACTIVE (non-`removed`) previous items — `byUrl` also
holds every long-removed record ever seen, so using its raw size trips the guard on healthy
categories.

**Central since 2026-10-09** (`docs/incident-2026-10-06-bcl-wnb-wipe.md`): `merge.js::guardLargeCategoryOnly`
runs inside BOTH merge paths (`finalize.js::finalizeCategoryScan` and the generic HTML path in
`category_scan.js`), so no adapter can skip it. For categories with ≥ `MASS_REMOVAL_GUARD_MIN_PREV`
(25) live listings: **0 discovered THROWS** (DB untouched → `FAILED(n)` → opposite-egress retry;
BCL answered a runner HTTP 200 `Total=0` and wiped 746 listings twice), and <60% preserves +
records a `GUARDED` entry (20+ h without a clean scan raises the `STUCK` alarm, `docs/ci-and-run-observability.md`). Below 25 live a shrink goes through, so discontinued small categories
retire, unless another category of the same store already came back empty or guarded in this run (`storeCollapsed`,
2026-12-24: Liquor On McLeod's shop empties every night and flipped ~80 bottles each time). It depends on config order: list
a store's large categories first. A store with no category of 25+ live is still unprotected. Same floor: ≥50% of discovered items with `price === ""` also THROWS (High Point's Barnet
API went all-null 2026-11-23 and every listing showed as a 100% drop). Per-adapter `avoidMassRemoval` calls remain; a second application is a no-op. It still does
NOT catch losing one page of many (see §"Windowed pagination navs") or losing a single boundary row
(see the ARC amendment above). Never `catch → warn → finalize(empty)` in an adapter: let it throw.

**URL migrations of removed records.** The skuKey rematch also falls back to a REMOVED record with
the same sku (only when no active one holds it) and reports it as restored at the new URL, deleting
the old row. Without it, a store that renames every URL while its category is wiped (W&B, 2026-10-06)
re-lists everything as `new_item` and strands each old URL as a permanent OOS duplicate.

**It also does not protect against the orphan-DB detector**, which bypasses the scan entirely and
rewrites a DB file directly — that was a separate store-wide data bug, fixed 2026-09-04 by routing
both the scanner and `orphan_dbs.js` through the single shared `db.js::dbFileForCategory()`. Any new
code that needs a category's DB path MUST use that helper; deriving it independently is exactly how
the two drifted. See root `CLAUDE.md` §"Three fake-flip-flop ROOT CAUSES fixed".

**`merge.js` skuKey rematch is for URL MIGRATIONS only.** It hard-`delete`s the old record, so it
must not fire when both URLs are live in the same scan — that means two distinct products colliding
on one normalized SKU, and deleting either makes the pair annihilate each other run after run. The
`!discovered.has(hit.url)` guard enforces this.

## HTTP Client (`src/core/http.js`)

- Retries with exponential backoff (default 6 retries)
- Timeout (default 25 000 ms)
- Configurable stagger delay between requests (default 150 ms)
- Per-store overrides: pass options when calling `http.fetch()` for stores with tight rate limits

## Utilities

| File | Purpose | When to use |
|------|---------|-------------|
| `src/utils/price.js` | Extract `$X.XX` from HTML/API | Always — don't hand-parse prices in store files |
| `src/utils/sku.js` | Normalize/classify SKUs | Always — use `normalizeSku()` for SKU extraction |
| `src/utils/html.js` | HTML parsing helpers | Extracting text/attrs from HTML strings |
| `src/utils/woocommerce.js` | WooCommerce-specific helpers | WC stores |
| `src/utils/url.js` | URL normalization | Strip noisy query params, resolve relative URLs |
| `src/utils/async.js` | `pMap`, `pLimit`, concurrency utils | Concurrent fetching |
| `src/utils/string.js` | String cleaning | Name normalization |
| `src/utils/text.js` | Text extraction | Strip HTML tags, decode entities |
| `src/utils/args.js` | CLI arg parsing + `clampInt` | Already used in main.js |
| `src/utils/time.js` | ISO timestamps | File-safe timestamp strings |
| `src/utils/sku_canonical.js` | DSU, `compareSku`, `normalizeImplicitSkuKey`, `buildGroupsAndCanonicalMap` | Shared canonical-SKU logic |

## Shared canonical-SKU logic

`src/utils/sku_canonical.js` (CJS) and `viz/app/sku_canonical.js` (ESM) are **parallel files** with identical logic. Since there is no build step, they must be kept in sync manually — if you change one, mirror the change in the other. Both are consumed by `src/utils/sku_map.js`, `viz/app/mapping.js`, and several tools.

`tools/lib/sku.js::normalizeImplicitSkuKey` is **intentionally different** (it also extracts any 6–10 digit substring, used by `build_viz_recent.js` and `rank_discrepency.js`) — do not fold it into the shared module.

## SKU Priority Order

1. 6-digit CSPC code (preferred — most stores carry these)
2. `id:NNNNN` — numeric product ID
3. `upc:XXXXX` — UPC barcode
4. `u:HASH` — URL-based fallback (synthetic, eligible for repair)

The `u:` prefix signals "I don't have a real SKU." Several stores have a second-pass "SKU hydration" step that fetches individual product pages to resolve these (budgeted to ~200 fetches per run to avoid explosion).

## Environment Variables

All optional. CLI flags take precedence over env vars.

| Variable | Default | Notes |
|----------|---------|-------|
| `STORES` | (all) | Comma-separated; same as `--stores` |
| `STORES_EXCLUDE` | (none) | Comma-separated stores to skip; same as `--exclude-stores` (CI uses it for the VPN-first stores) |
| `CONCURRENCY` | `6` | Global request worker pool (1–64) |
| `STAGGER_MS` | `150` | Delay between requests (0–5000 ms) |
| `MAX_RETRIES` | `6` | Per-request retries (0–20) |
| `TIMEOUT_MS` | `25000` | Request timeout (1000–120000 ms) |
| `DISCOVERY_GUESS` | `20` | Initial last-page probe for binary search |
| `DISCOVERY_STEP` | `5` | Step size for page discovery |
| `CATEGORY_CONCURRENCY` | `5` | Parallel category jobs |
| `DATA_DIR` | `./data/db` | DB output directory |
| `REPORT_DIR` | `./reports` | Report output directory |
| `DEBUG` / `TRACKER_DEBUG` | off | Enable verbose logging |

## Stores Reference

Stores tracked before the 2026-12 onboarding launch, minus the dropped ones (the stores added at the launch are listed in `src/stores/index.js` and `viz/app/stores.js`, with platform notes in `docs/writing-store-scrapers.md`; categories reflect current config —
note **Gin** is now scraped across all stores, not just whisky/rum). Region: BC =
British Columbia, AB = Alberta. Many AB stores run on **Shopify**, which is why
they often share raw SKUs across stores (the implicit "free" SKU links).

| Key | Store | Region | Scrape Method | Categories |
|-----|-------|--------|---------------|------------|
| `arc` | ARC Liquor | BC | Barnet network API | Spirits - Rum / Scotch / Whiskey / Gin |
| `bcl` | BCL (BC Liquor Stores) | BC | Elasticsearch Ajax browse | Whisky/Whiskey, Rum, Gin |
| `bsw` | BSW | AB | Algolia API | Scotch Whisky, Rum, Whisky, Gin |
| `canadianliquor` | Canadian Liquor Store | AB | Shopify HTML | Whisky, Rum, Gin |
| `clbspirits` | CLB Spirits | AB | Shopify HTML | Whisky, Rum, Gin |
| `colordevino` | Color de Vino | AB | WooCommerce | Whisky/Whiskey, Whisky SC SM, Rum, Gin |
| `coop` | Co-op World of Whisky | AB | Instacart GraphQL. `chain-*` = union of the 28 regular branches (see §"Co-op"); the rest = the World of Whisky shop, off the platform since 2026-12-31 | Chain Whisky / Rum / Gin, Canadian Whisky, Bourbon, Scottish Single Malts, American Whiskey, Other Whisky (Irish / Japanese / Rye / unsubjected), Rum, Gin |
| `elbowliquor` | Elbow Liquor | AB | elbowliquor.ca catalog pages + a product-page read for every card at $150+; tracks ONLY single-bottle listings (see §"Elbow Liquor") | Whisky |
| `craftcellars` | Craft Cellars | AB | Shopify `/products.json` + HTML fallback | Whisky, Rum, Gin |
| `gull` | Gull Liquor | BC | WooCommerce Store API | Whisky, Rum, Gin |
| `highlander` | Highlander Wine & Spirits | AB | WooCommerce | Whiskey, Rum, Gin |
| `kegncork` | Keg N Cork | AB | WooCommerce HTML | Whisky, Rum, Gin |
| `kwm` | Kensington Wine Market | AB | Custom session + binary-search pagination | Scotch, Rum, Gin |
| `legacyliquor` | Legacy Liquor | BC | Shopify GraphQL Storefront cursor pagination | Whisky, Rum, Gin |
| `liberty` | Liberty Wine Merchants | BC | WooCommerce | Whisky, Rum, Gin |
| `lime` | Lime Liquor | AB | Shopify HTML | Whiskey, Rum, Gin |
| `liquorama` | Liquorama | AB | Shopify (API) | Whisky, Rum, Gin |
| `liquorwarehouse` | Liquor Warehouse | BC | Shopify HTML | Whiskey/Scotch, Rum, Gin |
| `maltsandgrains` | Malts & Grains | AB | WooCommerce HTML | All Spirits, Gin |
| `marquis` | Marquis Wine Cellars | BC | Shopify GraphQL | Whisky, Rum, Gin |
| `newdistrict` | New District | BC | Barnet network API | Whiskey, Rum, Gin |
| `rmwsb` | Rocky Mountain Wine Spirits Beer | AB | Custom PHP site (2026-12-12, was Woo): POST `ajax_request?action=render_product_only` per category, stock from `ajax_request.php?action=quick_product` for EVERY listed product (listing includes sold-out; JSON-LD says InStock regardless), code from product-page JSON-LD only for urls without a known sku. ~11 min/run. Prices pre-tax as shown | Whiskey (American), Scotch Whisky, World Whisky, Rum, Gin |
| `silversprings` | Silver Springs Liquor | AB | WooCommerce Store API by slug (moved off Barnet 2026-12; startUrls keep the old Barnet values so DB files persist; shown prices include GST, recorded without it: `gstIncluded`) | Scotch / US / Canadian / Irish / World / Japanese whisky, Rum, Gin |
| `sierrasprings` | Sierra Springs | AB | WooCommerce Store API + HTML TMB blocks | Scotch/Single Malt, Canadian, Irish, American, World Whisky, Spirits, Gin |
| `strath` | Strath Liquor | BC | Divi Ajax Filter + WooCommerce Store API | Whisky, Spirits - Rum, Gin |
| `tudor` | Tudor House | BC | Shopify GraphQL Storefront (cursor paging, budgeted detail fetches) | Rum, Whiskey/Scotch, Scotch Selections, Gin |
| `vessel` | Vessel Liquor | BC | Shopify HTML `<product-card>` tags | Whisky, Rum/Cane Spirit, Gin |
| `vinearts` | Vine Arts | AB | Shopify GraphQL | Whiskey, Rum, Gin |
| `vintage` | Vintage Spirits | BC | Barnet network API | Whisky & Whiskey, Single Malt Whisky, Rum, Gin |
| `whiskydrop` | Whisky Drop | AB | Shopify HTML | Whisky, Rum, Gin |
| `willowpark` | Willow Park | AB | Shopify HTML + GQL SKU repair pass | Scotch, Rum, Gin |
| `wineandbeyond` | Wine and Beyond | AB | Shopify `/collections/*/products.json` only (`available` + `price`; since the 2026-10-06 rebuild the product pages carry no stock table) | Whiskey, Rum, Gin |
| `zyn` | ZYN The Wine Market | AB | Shopify HTML | Whisky, Rum, Gin |
