# LCBO + SAQ as Reference Stores — Feasibility + Plan

**Date:** 2026-10-05
**Status:** Research complete. Nothing implemented.
**Method:** Live fetches from a residential IP on 2026-10-05: curl against lcbo.com, saq.com and
the search APIs both sites call. SKU overlap was measured against the local
`.worktrees/data/viz/data/index.json` (34,595 rows, 14,330 skus, dated 2026-10-05 14:33). The
code touchpoints come from a grep and read of `src/`, `tools/`, `viz/app/` and `scripts/`.
Every claim is tagged **verified** (measured) or **inferred** (reasoned, not tested).

> ### Verdict at a glance
>
> | Retailer | Verdict | Why |
> |---|---|---|
> | **SAQ** (Quebec) | **GO** | Adobe Commerce Live Search GraphQL: clean JSON, explicit in-store and online stock flags, ~20 requests per run. |
> | **LCBO** (Ontario) | **GO, with one condition** | Coveo search API: clean JSON, ~15 requests per run. Its catalog-level stock fields disagree with LCBO's own per-store inventory page, so we need about a week of observation before trusting the "in stock" rule. |
> | **UI** | **Reference tier** | Add a `reference: true` store flag (regions `ON`/`QC`). Reference stores are left out of cheapest, best, exclusive, rarity, alerts and the `all` stats. They show as a collapsed "Elsewhere in Canada" block on item pages, behind a per-viewer setting. |
>
> **Main risk:** LCBO and SAQ item numbers overlap the BC/AB CSPC space. Most shared numbers
> are the same product, which gives free cross-province grouping. But 6 of the 151 LCBO overlaps
> are different products and would merge silently. Namespace the SKUs (§1.4).

---

## 1. Data access

### 1.1 LCBO — Coveo search API (verified)

- **What lcbo.com runs.** Magento behind CloudFront (`via: … cloudfront.net`). Search and
  category grids are served by **Coveo Cloud**. The homepage embeds the org id and a public
  search token in plain text:
  `Coveo.SearchEndpoint.configureCloudV2Endpoint("lcboproductionx2kwygnc", "xx883b5583-…")`.
  The legacy `lcboapi.com` service is long gone and was not used. No GraphQL endpoint was found.
- **Endpoint.** `POST https://platform.cloud.coveo.com/rest/search/v2?organizationId=lcboproductionx2kwygnc`
  with `Authorization: Bearer <token>` and a JSON body
  `{aq, numberOfResults:100, firstResult, sortCriteria:"@ec_final_price descending"}`.
  - **Category filter:** `@source==ProductsEN @ec_category=="Products|Spirits|Whisky" @ec_visibility==(3,4)`.
  - **The `@source` filter is required.** The same index also holds `B2B_ProductsEN`
    (wholesale.lcbo.com), `ProductsFR` and article sources.
  - **Sort field:** `@permanentid` is not sortable (`InvalidSortField`). Price sort works.
- **Category sizes** (`ProductsEN`, 2026-10-05):

  | Category | Total | `is_buyable` | `stores_stock==true` |
  |---|---|---|---|
  | Whisky | 976 | 765 | 334 |
  | Rum | 216 | 193 | 121 |
  | Gin | 240 | 227 | 119 |

  Paging all 976 whisky rows took 10 requests and 4.9 s with no throttling. The returned rows
  held 975 unique ids.
- **Fields per row** (about 6 KB raw):
  - **Identity and price:** `permanentid` (the SKU, 2–6 digits), `ec_name`, `ec_final_price`,
    `ec_thumbnails`, `clickableuri`.
  - **Product attributes:** `lcbo_unit_volume`, `lcbo_alcohol_percent`, `upc_number`,
    `ec_brand`, `lcbo_region_name` / `lcbo_subregion_name`.
  - **Stock-related:** `is_buyable`, `out_of_stock`, `online_inventory`, `stores_stock`,
    `stores_inventory`, `lcbo_program` (Vintages, Whisky Shop Collection, …), `sell_rank_*`.
- **Stock signal: the open problem.**
  - **The per-store page.** `https://www.lcbo.com/en/storeinventory/?sku=N` is server-rendered
    HTML with a city/address/quantity row for every store.
  - **Benromach 10 (`21976`).** It has `stores_inventory:"28"` and `online_inventory:28` in Coveo,
    but its per-store page lists **373 stores**. So `stores_inventory` is not a store count. It
    looks like online or warehouse units.
  - **Spot checks** against the per-store page:
    - `251371` (Canadian Club PET) has `stores_stock:false`, but its page lists hundreds of stores.
    - `251397` (Walker's PET) has `stores_stock:true`, but its page lists 0 stores.
    - Conclusion: **`stores_stock` is not a reliable "in stores" flag.** It may be scoped to a
      default store. **Inferred:** a default-store scope is my guess, not tested.
  - **Rejected option:** fetching the per-store page for each SKU would mean about 1,400 HTML
    fetches, roughly 1 hour at our 2.5 s per-host pacing. That is not viable.
  - **Proposed listing rule:** `is_buyable=="true" && out_of_stock=="false"`. That gives about
    1,185 rows. It is closer to "LCBO currently sells it" than to "on a shelf near you". For a
    reference store that is the right meaning, but it **needs a week of observation**. Watch
    that the rule doesn't flap and that delisted items actually drop.
- **Anti-bot.**
  - **Verified:** CloudFront on lcbo.com and Coveo's SaaS host, with no challenge from a
    residential IP.
  - **Inferred:** the Azure datacenter IP is probably fine. `platform.cloud.coveo.com` is a
    multi-tenant API that serves browsers worldwide, not a Cloudflare-fronted shop. Not tested
    from CI, so the first CI run decides.
- **Robots / ToS.**
  - lcbo.com robots disallows `/*?` and `/catalogsearch/`. The Coveo host is a different origin.
  - **ToS not reviewed.** This is an open question for the owner.
  - The token is public and embedded in the page, but it can rotate. The adapter should read it
    from the homepage each run, not hardcode it.
- **Spot checks.**
  - **Benromach 10:** `21976`, $69.50, 750 ml.
  - **Appleton Signature:** `177808` 750 ml at $33.45, plus 200, 375, 1140 and 1750 ml sizes.
    `177808` is the **same number** BCL, ARC and BSW use for Appleton Signature (see §1.4).

### 1.2 SAQ — Adobe Commerce Live Search GraphQL (verified)

- **What saq.com runs.** Adobe Commerce (Magento, Luma) behind Fastly (`x-served-by:
  cache-yul…`). Product grids come from Adobe **Live Search**, which is not Coveo. The page embeds
  everything needed to call it:
  - `apiUrl: https://catalog-service.adobe.io/graphql`
  - `environmentId: 2ce24571-…`
  - `apiKey: 7a7d7422…`
  - the codes `websiteCode base`, `storeCode main_website_store`, `storeViewCode en`
  - `customerGroup b6589fc6…`
- **Endpoint.** Send a `POST` with those values as `Magento-*` / `X-Api-Key` headers and the
  query `productSearch(phrase:"", page_size:100, current_page:N, filter:[{attribute:"categoryPath",
  eq:"products/spirit/<cat>"}])`.
  - The API errors on out-of-range pages (`FAILED_PRECONDITION … Maximum valid page is 4`), so
    paging must stop at `page_info.total_pages`.
  - **Tested:** paging all three categories took 20 useful requests.
  - **Inferred:** about 50 s per run at our pacing.
- **Category sizes** (`categories` facet, 2026-10-05):

  | Category path | Total | `in_stock_in_store=1` | `inStock` (online) |
  |---|---|---|---|
  | `scotch-and-whisky` | 1,194 | 583 | 117 |
  | `rum` | 390 | 232 | 111 |
  | `gin` | 393 | 273 | 187 |

  The `availability_front` facet also offers "In store", "Online", "Sold out" and "Available
  shortly".
- **Stock signal.** It is cleaner than LCBO's: there is an explicit `in_stock_in_store` attribute
  plus the GraphQL `inStock` flag. **Proposed rule:** `inStock || in_stock_in_store=="1"`, about
  1,100–1,200 rows. Per-store availability exists as a facet ("Availability at my favourite
  store") but we don't need it, because we keep one aggregate per store by convention.
- **SKUs and names.**
  - SAQ codes are mostly 8 digits (1,893 of 1,977); the rest are 2–6 digits.
  - The English store view returns mostly English names, with some French leaking through
    ("Appleton Estate 15 ans", "Talisker 10 ans …").
  - Names are often **brand-only** ("Beefeater", "Gordon's", "Bombay Sapphire"), with the
    category carried in attributes (`identite_produit`). The adapter should append it, or the
    linker will see very thin names. **Inferred.**
- **Anti-bot.**
  - **Verified:** no challenge on saq.com or on catalog-service.adobe.io from a residential IP.
  - **Inferred:** the Adobe SaaS host is unlikely to block Azure.
- **Robots / ToS.** Robots disallows `/catalogsearch/` and `/catalog/product/view/`. The GraphQL
  host is a separate Adobe origin. **ToS not reviewed.**
- **Spot checks.**
  - **Benromach 10:** `15335305`, $75.00, 700 ml. Present but **sold out**: `inStock:false`,
    `in_stock_in_store:"0"`.
  - **Appleton Signature:** `177808` 750 ml at $33.50 (in stock), plus `11464257` (1140 ml),
    `14969091` (375 ml) and `390260` (1750 ml).

### 1.3 Adapter shape (inferred from the code)

Neither site fits Shopify, Woo or Barnet. Both would be **bespoke JSON adapters**:
- the scan loop of `liquorama.js` (a clean REST paginator);
- the search-hit → item mapping of `bcl.js::bclHitToItem`.

Each needs:
- a one-request config bootstrap per run (homepage → token / environment id);
- one closure per category;
- `finalizeCategoryScan`.

Effort is about half a day each, including the `--debug --maxPages` dry run.

| | LCBO | SAQ |
|---|---|---|
| Requests per run | ~1 bootstrap + 15 | ~1 bootstrap + 20 |
| Runtime per run (2.5 s/host pacing) | ~40 s | ~55 s |
| Rows kept (in stock) | ~1,185 | ~1,100–1,200 |
| Closest pattern | `liquorama.js` loop + `bcl.js` mapping | same |

### 1.4 SKU format and collisions (verified, measured)

Under today's `normalizeSkuKey` rules, ids of 6 or fewer digits are zero-padded to a 6-digit
CSPC, and longer ids become `id:N`. The overlap with the current catalog is:

| | Listings | Numbers already in `index.json` | Same product | **Different product** |
|---|---|---|---|---|
| LCBO | 1,432 | 151 | 145 | **6** |
| SAQ | 1,977 | 71 | 71 | 0 |
| LCBO ∩ SAQ | — | 59 shared numbers (Aberlour A'bunadh, Bowmore 12, Talisker 10, JW Red, …) | | |

The six LCBO collisions:

| SKU | LCBO product | Existing BC/AB listing |
|---|---|---|
| `209213` | Beefeater | Potter's White Rum |
| `667014` | Fortress Rum | Auchentoshan 12 |
| `060608` | El Dorado 12 | Wiser's Red Letter |
| `014723` | Weller CYPB | Nikka Yoichi |
| `039915` | WhistlePig Campstock | Stillhead Rhubarb |
| `002808` | Bacardi Gold PET | Bacardi Gold 375 ml (size) |

"Same product" was judged by a shared brand token, so it is a heuristic. The shared numbers look
like national CSPC codes that the provinces partly reuse. That makes them useful, but not a key we
can trust.

**Recommendation: namespace both stores' SKUs** (`lcbo:21976`, `saq:15335305`). This needs a
small `src/utils/sku.js` change: a new recognised prefix, and `displaySku` stripping it like
`c:`.

**Why namespace:**
- **Reference stores should never silently merge into a western product.** A wrong merge
  corrupts BC/AB price history and alerts. That is the costliest failure in this project, and the
  same precision-over-recall rule that governs auto-linking applies here.
- **The alternative leaks.** Keeping raw numbers and listing the 6 collisions in
  `sku_collisions.json` would work today, but new collisions would arrive unannounced every time
  LCBO adds a product.

**What namespacing gives up:** about 200 free cross-province groupings. Most of them come back
through the auto-link classifier (§2.3). The UPC (`upc_number` on LCBO, `cup` on SAQ) could also
become a scored linker feature later.

---

## 2. Pipeline cost

Current baseline: 34,595 index rows, ~469 B per row, `index.json` 16.0 MB. LCBO plus SAQ add about
**2,300–2,400 live rows (+7%)**. The `removed` rows that accumulate over time are extra.

| Area | Effect | Recommendation |
|---|---|---|
| `data/db/**` growth (~36 MB/mo today across 36 stores) | **Inferred:** +2–4 MiB/mo. Both monopolies reprice on fixed cycles (LCBO runs 4-week periods), so churn per row is likely below the private-store average. | Accept. Re-measure after 30 days with the `objectsize:disk` method in CLAUDE.md. |
| `index.json` (Release asset, not in git) | +~1.1 MB (+7%). | Accept. It stays in the release-asset pattern. |
| Per-SKU cache tarball (~1.8 MB) | +~2,400 small files, roughly +15%. | Accept. |
| Embeddings re-encode (13,785 SKUs in ~12 s) | +~2,400 SKUs, about +2 s. The asset grows ~+7 MB. | Accept. The freshness assert covers the new SKUs automatically. |
| Auto-link classify (`--since 2`) | **The onboarding run anchors all ~2,400 new SKUs at once.** That is a backlog sweep, and CLAUDE.md says those must **not be applied blind**. | Run the first classification by hand as `--dry-run`, triage it, and apply it as a proposal. After that, the normal `--since 2` cadence. |
| Rarity | Breadth counts every store equally (`src/utils/rarity.js` breadth = `stores.length`). Ontario/Quebec listings would make western-scarce bottles look common. | **Exclude.** Rarity means "hard to get where the owner buys". |
| Email pack | No store filtering today: `computeCheapest`, `offersForCanon` and `marketIndicators` would count Ontario/Quebec stock. Onboarding would fire about 2,400 `new_item` events. | **Exclude at ingest**, next to the `sku_hidden` filter (`build_email_event_pack.js:335-342`). |
| `recent.json` | The same onboarding burst, about 2,400 "new" rows. | Exclude, in `build_viz_recent.js`. |
| Common listings / `#/stats` | `all` includes every store (`build_common_listings.js:97-101`). Adding two big stores puts a step change in the `all` market median on onboarding day. | Exclude from `all`. Keep the groups at `all/bc/ab`; don't add an `on`/`qc` group in v1. |
| Run report "(Cheaper at X)" | `src/tracker/db.js:128` `buildCheapestSkuIndexFromAllDbs` runs over every store. | Exclude reference stores. |
| CI | ~100 s more on big runs. Neither store needs the VPN, assuming the API hosts accept Azure. | Big runs only, not the small list. |

All of these exclusions read one predicate. Define `isReferenceStore(storeKey)` in
`src/stores/index.js` (beside `getStoreRegions`) and mirror it in `viz/app/stores.js`. It is used
at 10+ call sites, so it earns a helper.

---

## 3. UI plan

### 3.1 How region works today (verified)

- **Two hand-synced sources.**
  - `src/stores/*.js` sets `region: "BC"|"AB"`. Only `build_common_listings.js` reads it.
  - `viz/app/stores.js` keeps its own hardcoded `STORES` with a lowercase `region`.
  - `index.json` rows carry no region.
- **Code that assumes exactly two regions:**
  - `store_set.js:21,53,80-84`
  - `components/store_set_selector.js:16-19` (`REGION_ORDER`)
  - `stores_page.js` (`BC_STORES` / `AB_STORES` columns)
  - `settings_page.js:252,402`
  - `stats_page.js:902,947`
  - `build_viz_stats_series.js:214`
  - `run_daily.sh:130`
  - `rank_discrepency.js`
  - `item_page.js:1113`
  - **Consequence:** a store with a third region would quietly **vanish** from the store-set
    picker, `#/stores` and the email-rule `<select>`.
- **Existing bug.** `item_page.js:1113` builds the "Alberta" median line as "everything not in
  `item_chart.js::BC_STORE_NAMES`". That list is stale: it is missing liberty, highpointbws,
  newdistrict, marquis and liquorwarehouse. As written, LCBO and SAQ would land in the Alberta
  median. Fix it by keying on `storeById().region`.
- **Cheapest, best, exclusive and store-count logic ignores region everywhere.** Locations:
  - `catalog.js:118-126` (`aggregateBySku`)
  - `search_page.js:287-295,613,690`
  - `store_page.js:340-355,410-425`
  - `shortlist_page.js:497-646`
  - `item_page.js:675-776` (cheapest pin, Vancouver/Victoria pins, "≤3 stores all featured")
  - `build_share_pages.mjs:69-77`
- **Display tiers.** `catalog.js:10-21` `STORE_DISPLAY_TIER` defaults unknown stores to 7. A
  reference row that has a photo rises to 6 and can win the item's display name and photo.
  That's acceptable, but cleaner if reference stores are pinned to the lowest tier.

### 3.2 Options

| Option | What it is | Verdict |
|---|---|---|
| **A. Full third/fourth region** (`on`, `qc`) | Treat them like any other store. | **Reject.** It pollutes cheapest, best, exclusive, rarity and alerts, and every two-region whitelist above must change anyway. |
| **B. Reference flag (recommended)** | `region: "ON"/"QC"` plus `reference: true` on both store lists. Every comparison and aggregate drops reference rows; a few views add them back explicitly. | **Recommend.** One predicate, explicit opt-ins, and BC/AB behaviour stays byte-identical. |
| **C. Separate artifact** (`reference.json`, kept out of `index.json`) | Total isolation. | Reject for v1. It needs a second loader, a second per-SKU cache and second linking, which doubles the SKU-identity surface the project keeps one of on purpose. |

### 3.3 Option B in detail

1. **Store metadata.**
   - `viz/app/stores.js`: add the two entries with `reference: true`, region `on`/`qc`, a muted
     colour and a logo.
   - Export `isReferenceStore(id)`.
   - Mirror the flag in `src/stores/lcbo.js` / `saq.js`.
2. **Catalog.** In `catalog.js::aggregateBySku`, compute `cheapest*`, `stores` and `storeCount`
   from non-reference rows only. Keep reference rows on the aggregate as `refRows[]`.
   - **Edge case:** a sku carried only by LCBO/SAQ is reference-only. By default it is hidden
     from search, store and shortlist results. With the setting on, it shows with a "Reference
     only" badge and no best-price styling.
3. **Store-set picker.**
   - Reference stores are not in `builtInPresets()` and are excluded from the "All" preset.
   - With the setting on, they appear as a separate disabled-by-default group ("Reference —
     ON/QC") in `store_set_selector.js`.
   - `#/stores` (`stores_page.js`) gets a third, de-emphasised section.
   - The email-rule `<select>` in `settings_page.js` must not list them, because alerts exclude
     them.
4. **Item page: the main surface.**
   - Under the BC/AB store list, add a collapsed **"Elsewhere in Canada"** block. It shows one
     row per reference store: price, province, stock state, and a link out.
   - The block is ignored by the cheapest and featured-pin logic (`item_page.js:675-776`).
   - On the chart, reference lines are off by default. When on, they are thin and dashed and
     never part of the BC/Alberta medians.
   - Optionally, show a delta chip ("BC best is 12% above LCBO"). That is the one comparison
     the owner actually gets value from.
5. **Settings.**
   - Add a toggle "Show Ontario/Quebec reference prices" in the existing `.switch` markup.
   - Store it in localStorage (`stviz:v1:showReference`, wrapped in try/catch). It is a
     per-viewer convenience, so it doesn't need the Worker API.
   - Default: **off for list pages, on for the item-page block** (collapsed). Owner call; see
     the open questions.
6. **Stats.** No change in v1. Reference stores stay out of `all/bc/ab`.
7. **Mobile** (viz/CLAUDE.md design system).
   - The item-page block is a vertical list, so it fits the existing stacked store-row layout.
   - Its expand/collapse control needs a 44 px target on coarse pointers.
   - The settings toggle uses `.switch` with a ≥16 px label.
   - Any new colour token (muted reference hue) must be declared in all four theme places
     (`:root`, `prefers-color-scheme: light`, `[data-theme=light]`, `[data-theme=dark]`).
   - No new nav tab, so `.tabDup` and the §14 media query are untouched.

---

## 4. Phased plan

| Phase | Scope | Gate to next |
|---|---|---|
| **0 — owner decisions** | §6 questions: ToS stance, namespace vs raw SKUs, defaults. | Answers. |
| **1 — adapters, not committed to data** | Write `src/stores/lcbo.js` and `saq.js` and run locally with `--debug`. Add the `lcbo:`/`saq:` prefix to `sku.js`. Run a 7-day local shadow comparing LCBO's in-stock rule against spot-checked per-store pages. | The stock rule is stable; no flapping (use the git-log active-count method from CLAUDE.md). |
| **2 — exclusion plumbing (before any data ships)** | Add `isReferenceStore` in src and viz, then exclude reference stores from: the email pack ingest, `build_viz_recent`, `build_common_listings` (`all`), `rarity`, the report's cheapest index, and `build_share_pages`. Fix the `item_page.js:1113` Alberta-median bug. | An email pack and `recent.json` built with the new DBs present are byte-identical to the ones built without them. |
| **3 — register + CI** | Add both stores to `createStores()` (big runs). Hand-run the first auto-link classify as a dry-run, triage it, and apply it as a proposal. | First CI run: both stores scrape from Azure. |
| **4 — UI** | §3.3 items 1–7. | Desktop and mobile check of an item with LCBO+SAQ+BCL listings and of a reference-only sku. |
| **5 — review after 30 days** | Re-measure data-branch growth and link quality (how many of the ~200 cross-province pairs got linked). Decide on a UPC feature. | — |

**Effort (inferred):**

| Phase | Estimate |
|---|---|
| 1 | ~1 day |
| 2 | ~1 day |
| 3 | ~0.5 day, plus the link triage |
| 4 | ~1.5–2 days |
| **Total** | **~4–5 working days** |

Phase 2 is the part that must not be skipped. Without it, onboarding fires about 2,400 alert
events and shifts every market statistic.

---

## 5. Verified vs inferred

- **Verified:**
  - both APIs, their auth bootstrap, and the category totals and in-stock counts;
  - paging behaviour and request counts;
  - the field semantics noted above, including LCBO's `stores_stock` mismatch;
  - both spot checks;
  - the SKU overlap and collision counts against `index.json`;
  - every code touchpoint cited.
- **Inferred:**
  - behaviour from Azure IPs;
  - churn and data-branch growth;
  - per-run runtime under our 2.5 s pacing;
  - effort;
  - ToS posture (not read).

## 6. Open questions for the owner

1. **ToS.** Is using the sites' own public search APIs (third-party Coveo and Adobe hosts, with
   public tokens embedded in the page) acceptable? Neither ToS was reviewed.
2. **SKUs.** Namespace (`lcbo:`/`saq:`; recommended) or keep raw numbers and maintain collisions
   by hand? Namespacing gives up ~200 free cross-province groupings, which come back through
   auto-link.
3. **LCBO stock meaning.** Is "LCBO sells it" (`is_buyable`) good enough for a reference row, or
   is real shelf presence wanted? Shelf presence is not affordable per run.
4. **Defaults.** Should the item-page "Elsewhere in Canada" block be visible (collapsed) by
   default? Should reference-only skus ever appear in search?
5. **Linking budget.** Is a one-time triage of the onboarding auto-link sweep acceptable? It
   is estimated at a few hundred pairs. Or should LCBO/SAQ stay unlinked except for exact
   matches?
6. **Scope.** Whisky, rum and gin only, mirroring the western scope. SAQ's
   `scotch-and-whisky` includes all whisky.
