# Store bottle size, ABV and barcodes on every listing

Written 2026-12-25. **Status: storage, every feed and the product-page reader are built (2027-01-01), tested on staged copies.** Not done: the public API, the site, and
the linker (§"Still to do"). The sections from "Where we are" down are the original plan; where they differ, this part is right.

## As built (2027-01-01)

- **Row keys** `ml`, `abv`, `upc`, plus `pageRead` (the day the product page was read). Titles are never changed. Parsing: `src/utils/bottle_facts.js`. They are not counted as listing
  changes, and a value missing from today's feed keeps the old one.
- **Descriptions are used for ABV**, against the plan: a labelled strength ("46% ABV", "bottled at 46%"), only when the text names exactly one. 504 of 513 agreed with the title or tag.
- **Product pages** (`src/tracker/page_facts.js`): kwm, kegncork, strath, rmwsb, vessel, willowpark (the last two through Shopify's `<product>.js`). Runs after all stores are scanned,
  at most 40 pages per store per run, new listings first. A value found is kept for good. When size or strength is still unknown the page is read again after 90 to 149 days, the day
  depending on the url. A failed request is not recorded, so the next run tries again. Off in the fast lane (`--skip-page-facts`) and under `--maxPages`.
- KWM is only in the two big runs a day, so its ~1,100 pages take about two weeks. Keg N Cork and Strath pages took 40 per run without errors.
- Shopify answers 429 to curl but not to Node's `fetch`. Test those pages with Node.
- Live share of rows with a value after one scan: BC Liquor 100% size and ABV, BSW 98% / 100%, ARC 99% / 82%, Mid Island Co-op 99% / 84%, John B 100% / 45%, Liquorama 100% / 99%, CLB 91% / 8%,
  Crown Cellars 87% / 0%. Vessel's pages give a barcode and rarely more.
- **700 and 750 mL are the same size, and so are 350 and 375 (owner, 2027-01-01).** `ml` keeps the store's number; compare sizes only through `canonSizeMl` in
  `viz/app/linker_page/size.js`. Field against title by that rule: 6 clashes in 4,649 checks (4 at CLB Spirits, 1 title typo, 1 pack of minis).

## Still to do

- Public API: `offerSize` in `tools/build_public_api.mjs` could fall back to `ml`.
- Linker: it reads a fixed size and ABV snapshot shipped with its model. Using the live values needs wiring and a retrain (`docs/handoffs/linker-v2-next-review.md`).
- Site: nothing is shown yet.

## Where we are

A row in `data/db/*.json` holds `name`, `price`, `sku`, `url`, `img`, `removed`, and nothing else. Size and ABV are only known when the title states them:
41% of the 49,332 live listings state a size and 4% an ABV. Many stores send both in the same response we already download, and the adapters drop them.

## Why do it

- **Linking.** Two sizes with the same title cannot be told apart without it. In the linker v2 tests, size and ABV from the feeds took links found at 99% precision from
  82.8% to 83.3% overall, and from 80.3% to 83.0% on the stores added in December (5-seed averages, half-cleaned labels, 2026-12-25). Only about half the listings had a known size and
  a fifth a known ABV in that test, so wider coverage should help more; that is not measured.
- **Listings filed under the wrong code.** Production joins listings by code without checking them. A 750 mL row on a 375 mL code shows up at once when both sizes are known.
- **Barcodes** connect stores that use barcodes (1,510 rows are keyed `upc:` today) with stores that use CSPC codes, with no title matching.
- **The site and the API:** price per 100 mL, a size filter, ABV on the bottle page.

## What each platform sends

Live listings on 2026-12-25. "In the title" is a simple pattern match on our stored names. Feed figures come from one pass over 84 Barnet, Shopify and WooCommerce stores on 2026-12-24.

| Platform | Stores | Live listings | Size in title | ABV in title | Available without extra requests |
|---|--:|--:|--:|--:|---|
| Barnet | 51 | 15,299 (31%) | 35% | 0% | `unit_name` (size) on 100% of spirits rows, `alcohol` (ABV) on 59% |
| Shopify | 21 | 13,648 (28%) | 50% | 4% | No size or ABV field. Tags name a size on 30% of products, the description an ABV on 11% |
| Own code | 18 | 12,539 (25%) | 31% | 6% | Differs per store. BC Liquor sends `volume`, `alcoholPercentage` and `upc`; the other 17 are unchecked |
| WooCommerce | 12 | 4,849 (10%) | 32% | 17% | `attributes`: 1,350 of 6,009 products carry a `SIZE` / `Size` value |
| gulp | 7 | 2,084 (4%) | 99% | 0% | Size is already added to the title. ABV unchecked |
| Wix | 3 | 500 (1%) | 54% | 0% | Unchecked |
| iOrders | 1 | 413 (1%) | 100% | 0% | ABV unchecked |

**Barnet alone would take known sizes from 41% to about 61% of live listings, and ABV from 4% to about 23%.**

The 18 stores with their own code: albertabeerexchange, alwaysliquor, bcl, bsw, coop, craftcellars, elbowliquor, kegncork, kwm, liquorama, liquorbank, marquis, rmwsb, shopnsave, tudor,
vessel, willowpark, wineandbeyond. Some of them (Craft Cellars, Keg N Cork, Willow Park) are Shopify shops underneath.

## Order of work

1. **Storage plus Barnet.** One shared row builder (`src/utils/barnet.js::barnetItemToTracked`) covers 51 stores.
2. **BC Liquor**, including the barcode. Its codes are the ones most BC stores share, so its size, ABV and barcode help whole products and not just its own rows.
3. **WooCommerce attributes, Shopify tags.**
4. **The other own-code stores, gulp, Wix, iOrders:** look at one raw response each and fill in the table above.
5. **Product pages**, for stores whose list feed has nothing. One request per NEW listing, once, never a re-read of the catalog. Decide this only after steps 1 to 4 show what is still missing.

## Storage

Add three optional keys to a row: `ml` (whole number), `abv` (number), `upc` (string). Leave the key out when the store does not say; never write 0 or a guess.
They hold only what the STORE'S FIELD says. Titles keep being parsed where they are read, so a better title parser never needs a data rewrite, and a clash between field and title stays visible.

Code that has to change, all of which drops unknown keys today:
- `src/tracker/db.js`: `readDb` and `buildDbObject` both list the fields they keep.
- `src/tracker/merge.js`: an existing row is rewritten only when its name, price, sku, image or url changed, so a new size alone would never be saved. A row that lost its size in today's feed keeps the old one, as images do.
- **Do not count these as changes** (`metaChangedItems`), or the first run reports tens of thousands of updates.
- `tools/build_viz_index.js` (the linker and the site read `index.json`), then `tools/linker_ml/featurize.mjs`, `docs/public-api.md` (v1 fields are add-only).

Price history is safe: `tools/build_viz_sku_cache.js` compares only price and removed, so these commits add no price events. The first run rewrites every file of the covered stores once
(`data/db` is 21 MB uncompressed in total). After that a file is still written only when something in it changed, so round ABV to one decimal to stop pointless rewrites.

## Traps

- Barnet sizes are typed by hand and cut to four characters in places: `750ML`, `750mL`, `750ml`, `750M`, `750`, `1.14L`. A bare `750` is millilitres.
- Barnet `alcohol` is `0.0000` when unknown. Treat it as missing, not as 0%. Accept 20 to 75 only, and look at what falls outside.
- The stores make mistakes. A size or ABV clash is a reason for a second look, never proof on its own.
- Shopify `grams` is the shipping weight and is unreliable (a 375 mL bottle at 1,400 g). Do not derive a size from it.
- ABV in a description can belong to another bottle or a cocktail. Keep it out of `abv`; if it is used at all, store it separately.
- 700 and 750 mL count as the same size when linking (`viz/app/linker_page/size.js`), and case-of-6 rows can carry the single bottle's size.

## Open questions for the owner

1. Are the size and ABV shown on the site, or kept for linking only at first?
2. Is step 5 (one page request per new listing) acceptable for stores that block bots?

Working data (local, git-ignored): `audit/linker-v2-2026-12-24/feed/feed.jsonl`, written by `scripts/feedtap.js` in the same folder; joined and tested by `scripts/feedarm.py`.
