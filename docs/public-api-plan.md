# Public API: plan and scope (approved and built 2026-12-22)

What callers see is in `docs/public-api.md`; this file keeps the reasons and measurements.

Replaces "run Nathan's builder" (feed request v5, 2026-12-21). We publish general product and offer data;
callers choose their own filters. Bar 532 is one caller and gets nothing built specially for it.
Measured 2026-12-22 on the live index.

## Decided (owner, 2026-12-22)
- Files on the site plus a query endpoint. Public, read-only, no key.
- No new infrastructure: files in `spirit-tracker`, endpoint in the existing `spirit-tracker-api` worker, Free plan.
- Every query must name one spirit type, and results are paged with a maximum page size.
- In-stock and sold-out listings are both available, but separately.
- Only known facts: a size the listing does not state is `null`, never assumed or copied from another store.
- All code is ours. Nothing of Nathan's runs in our deploy.

## Part 1: files (`spirit-tracker`)
`tools/build_public_api.mjs` runs in `pages.yaml` on every deploy (about 8 a day; takes under 2 s) and writes
`https://spirit.codexwilkes.com/data/api/v1/`:

| File | Contents | Gzipped |
|---|---|---|
| `index.json` | list of the files, build time | <1 KB |
| `stores.json` | 115 stores | 4 KB |
| `gin.json` | 929 products in stock somewhere | 0.26 MB |
| `rum.json` | 1,101 | 0.36 MB |
| `whisky.json` | 5,905 | 1.6 MB |
| `untyped.json` | 28 with no clear type | 4 KB |
| `gin-soldout.json` and so on | sold-out listings per type, about 14,000 in total before hidden ones are removed | not measured |

Plus a small lookup file per type that only the endpoint uses (see Part 2).

- **Store:** id, label, aliases, region, cities, favourite, trackedSince, lastScrapedAt, offerCount.
- **Product** (one linked group): id, aliases, name, type, image, rarity, firstSeenAt, firstSeenAtTrackingStart, offers.
- **Offer** (one store listing): store, sku, name, price, sizeMl, pack, url, firstSeenAt, inStockSince,
  lastOutOfStockAt, previousPrice, priceChangedAt.
- **Sold-out files** use the same shape, one entry per listing that is gone, with its last price and when it sold
  out. `inStockElsewhere` says whether another store still has the product.
- `firstSeenAtTrackingStart` marks bottles already on the shelf when we began tracking a store. Without it "new in
  30 days" returns 1,064 products, mostly the December launch; with it, 187.
- Price and stock changes that revert within 48 h are ignored, as elsewhere on the site.
- Hidden listings are excluded. Full price history stays available at `data/skus/<sku>.json`, already public.
- A failed build fails the deploy, so the last good site and feed stay live (same as the share pages step).
- Fields are only ever added in `v1`. Removing or changing one means `v2`. One exception: the owner had `priceBasis`
  removed on 2026-12-22, the launch day, because every price is recorded pre-tax.

## Part 2: query endpoint (`spirit-tracker-api`)
Reads the Part 1 files and filters them. No database, no KV, no second copy of the data.

- `GET /v1/products?type=gin|rum|whisky|untyped` (required), with:
  - `stock=in` (default) or `out`
  - `store`, `region`, `city`, `favourite`, `q`, `minPrice`, `maxPrice`, `minSizeMl`, `maxSizeMl`, `pack`,
    `minRarity`, `maxRarity`, `newSince`, `priceDropSince`, `restockedSince`
  - `sort`, `limit` (default 25, max 50), `offset`; the reply includes the total match count
- `GET /v1/products/<sku>?type=...`: one product, by its id or any alias
- `GET /v1/stores`
- Store, price, size and date filters apply per offer. A product is returned when at least one offer passes all of
  them, with only the passing offers unless `offers=all`.
- A size filter skips offers with no stated size unless `unknownSize=include`.
- A missing `type`, an unknown parameter or a bad value returns 400, never a silently unfiltered list.
- Dates filter by day, not by the minute.

**Staying inside the Free plan's 10 ms of CPU.** Paging alone does not help, because finding page 1 still means
reading every product. So the build also writes a compact lookup file per type holding only the filterable values and
each product's position in the full file. The worker filters on that, then reads only the products on the page.
Prototype on the live data, in Node on a dev machine:

| Type | Parse the full file | Lookup file + 50 products | Text search on top |
|---|---|---|---|
| gin | 7 ms | 1-2 ms | <1 ms |
| rum | 9 ms | 1-2 ms | <1 ms |
| whisky | 45 ms | 4-5 ms | 1 ms |

These are not Cloudflare numbers, so step 3 proves whisky on the real worker before the rest is built. If it is too
slow, whisky gets split further.

**Shared limits.** The Free plan's daily request cap is shared with logins, email alerts and the scrape clock. Replies
are cacheable for 10 minutes in browsers, but a heavy or abusive caller could still use up the cap. Callers wanting
everything are told to use the files, which do not touch the worker. The public code goes in its own file and is
routed first, so an error in it cannot reach the account code.

## Data gaps
| Gap | Size | Proposal |
|---|---|---|
| No bottle size in the listing | 27,601 offers (58%) | `null`. For 23,123 of them another store on the same product states a size, so a caller can infer it from the reply |
| No spirit type | 635 products, now 28 | Add the launch stores' category names to the site's list. An agent audit is not needed for 28; judge them by hand |
| Stores disagree on type | 73 products | Majority vote; the sample looks right |

The type gap also affects the site today: its type filters miss those products or show them under every type. Email
alerts keep their own copy of the list with the same gap.

## Not in v1
Writing data, accounts, webhooks, shipping, origin / style / ABV, an archive of past days, and anything
that scores or ranks for Bar 532.

## Steps
1. Finish the file builder, add the `pages.yaml` step, write `docs/public-api.md` for callers.
2. Owner commits. It goes live after the next tracker run merges `main` into `data`.
3. Add a minimal whisky query to the worker, owner deploys, we check its real CPU time.
4. Add the remaining filters, test against the live files, owner deploys.
5. Send Nathan the docs. His 500 mL cut-off, score and baskets are filters or logic on his side.

## Result
- Both parts are built. The search matches a plain filter over the full files on 384 queries over live data.
- Whisky's lookup is the main CPU cost: about 3 ms of a 4-5 ms request on a dev machine, paid only when a worker
  instance starts or its 5-minute copy expires. Live on 2026-12-22: 330 whisky searches
  (up to 25 at once) all returned 200, averaging 0.1-0.3 s. The CPU time itself was not read from Cloudflare. If CPU-limit
  errors (1102) ever appear, store the lookup's columns as binary (no parsing) before splitting the file.
- Email alerts now use the site's own spirit-type code (`viz/app/spirit_types.js`), so the two cannot drift.
