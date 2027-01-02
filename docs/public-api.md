# Spirit Tracker public API (v1)

Prices and stock for whisky, rum and gin at BC and Alberta liquor stores. Read-only, no key, any origin (CORS `*`).
Rebuilt after each scrape, about 8 times a day. Prices are what we last scraped: check the store before relying on one.

- **Search:** `https://spirit-tracker-api.brennan-a53.workers.dev/v1/...`
- **Whole files:** `https://spirit.codexwilkes.com/data/api/v1/...`
- **This document:** `https://spirit.codexwilkes.com/data/api/v1/README.md`

Use the search for a filtered page of results. To sync everything, download the files: the search shares a daily
request limit with the rest of the site.

## Quick start

```js
const api = "https://spirit-tracker-api.brennan-a53.workers.dev/v1";
const params = new URLSearchParams({ type: "gin", region: "bc", maxPrice: "60", minSizeMl: "500", sort: "price" });
const res = await fetch(`${api}/products?${params}`);
const body = await res.json();
if (!res.ok) throw new Error(body.error);
console.log(body.total, body.products);
```

## Examples

Open any of these in a browser. Change the dates to suit.

- [Springbank, cheapest first](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=whisky&q=springbank&sort=price)
- [Who has Roku gin, and for how much](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=gin&q=roku&sort=price)
- [Gin in BC under $60](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=gin&region=bc&maxPrice=60&sort=price)
- [Whisky under $150 at two stores, rarest first](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=whisky&store=gull,strath&maxPrice=150&sort=-rarity)
- [New whisky at one store, newest first](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=whisky&store=kwm&newSince=2026-12-15&sort=-firstSeenAt)
- [Recent whisky price drops](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=whisky&priceDropSince=2026-12-15&sort=price)
- [Rum back in stock in Vancouver](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=rum&city=vancouver&restockedSince=2026-12-15)
- [Whisky that just sold out, rarest first](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products?type=whisky&stock=out&soldOutSince=2026-12-15&sort=-rarity)
- [One bottle](https://spirit-tracker-api.brennan-a53.workers.dev/v1/products/156528?type=whisky)
- [All stores, with their ids](https://spirit-tracker-api.brennan-a53.workers.dev/v1/stores)
- Whole files: [file list](https://spirit.codexwilkes.com/data/api/v1/index.json), [all in-stock gin](https://spirit.codexwilkes.com/data/api/v1/gin.json)

Sorting by price puts miniatures first. `&minSizeMl=500&unknownSize=include` drops listings that state a smaller size
and keeps those that state none. For the next page, add `&offset=25`.

## Search

### `GET /v1/products`
`/v1/products?type=gin&store=gull,strath&maxPrice=60&sort=price`

| Parameter | Meaning |
|---|---|
| `type` | **Required.** `gin`, `rum`, `whisky` or `untyped` (the few we cannot classify) |
| `stock` | `in` (default) or `out`: see "Sold-out listings" |
| `store`, `region`, `city` | Ids from `/v1/stores`; several values separated by commas, any may match |
| `favourite` | `true` = only the stores Spirit Tracker recommends; `false` = only the others |
| `q` | Words that must all appear in the product's names. Accents and case are ignored; part-words match. Bottlers can be written the usual ways: `g&m` (send `&` as `%26`), `gordon and macphail`, `smos`, `tbwc` |
| `minPrice`, `maxPrice` | CAD, before tax. Both ends included |
| `minSizeMl`, `maxSizeMl` | Inclusive. Offers with no stated size are left out unless `unknownSize=include` |
| `pack` | `true` = name says pack, set or `3 x 200`; `false` = the rest |
| `minRarity`, `maxRarity` | 0 (everywhere) to 1 (hardest to find) |
| `newSince` | Product first seen on or after this date, not counting bottles already there when we began tracking |
| `priceDropSince` | Last price change was a drop, on or after this date (`stock=in`) |
| `restockedSince` | Came back after being sold out, on or after this date (`stock=in`) |
| `soldOutSince` | Sold out on or after this date (`stock=out`) |
| `offers` | `matching` (default) returns only the offers that pass the filters; `all` returns every offer of the product |
| `sort` | `name` (default), `price`, `-price`, `rarity`, `-rarity`, `-firstSeenAt` (newest). Price = the cheapest matching offer |
| `limit`, `offset` | Page size 1-50 (default 25), and how many products to skip |

Dates are `YYYY-MM-DD`, UTC. Store, price, size, pack, drop, restock and sold-out filters must all hold for the
**same offer**. `q`, rarity and `newSince` apply to the product.

```json
{ "version": 1, "generatedAt": "2026-12-22T16:57:05Z", "type": "gin", "stock": "in",
  "total": 212, "limit": 25, "offset": 0, "products": [ ... ] }
```

`generatedAt` can change between two pages if a new build lands; start again from `offset=0` if that matters.

### `GET /v1/products/<sku>?type=gin`
One product as `{ ..., "product": { ... } }`, found by its `id` or any of its `aliases`. Takes `stock` too.

### `GET /v1/stores`
The contents of `stores.json`.

### Errors
`{ "error": "..." }` with 400 (missing `type`, unknown parameter or bad value), 404, or 503 (try again shortly).
An unknown parameter is an error, never ignored.

## Files

`index.json` lists the files with their product counts and sizes. `gin.json`, `rum.json`, `whisky.json` and
`untyped.json` hold what is in stock; the same names with `-soldout` hold what is gone. `stores.json` holds the
stores. `lookup/` is internal to the search and can change at any time.

## Fields

A value we do not know is `null`. We do not guess.

**Store:** `id`, `label`, `aliases`, `country`, `region` (`bc`, `ab`), `cities`, `favourite`,
- `trackedSince`: when we began tracking it. Many stores were added on 2026-12-20.
- `lastScrapedAt`: when we last read any of its categories in full. Old = its data is stale.
- `offerCount`: listings in stock now. 0 = we no longer track it.

**Product** (the same bottle across stores):
- `id`: our product key. It can change when we link two products; the old one then moves to `aliases`. Store the id,
  and look it up in both.
- `aliases`, `name`, `image`, `type`
- `rarity`: 0 to 1, from how many stores have it on an average day and how fast it sells out, less when it has been sitting on a shelf. Price plays almost no part. Since
  2027-01-01 bottles the site marks rare start at about 0.26 (it was 0.6), so lower a `minRarity` chosen before then.
- `firstSeenAt`: earliest sighting at any store. If `firstSeenAtTrackingStart` is true, the bottle was already on the
  shelf when we began tracking that store, so this is not an arrival date.
- `offers`, cheapest first

**Offer** (one store's listing): `store`, `sku`, `name`, `price` (CAD, before tax), `url`, `firstSeenAt`,
- `sizeMl`: only when the listing's own name or link states one size. More than half do not. Other offers of the same
  product often do.
- `pack`: from the name only
- `inStockSince`, `lastSoldOutAt`: start of the current time in stock, and when it last sold out before that
- `previousPrice`, `priceChangedAt`: the last price change, up or down. `null` when it never changed, or when one store
  has two listings with the same sku

A price or stock change that reverts within 48 hours is treated as a glitch and ignored.

A real in-stock product:

```json
{
  "id": "862890",
  "aliases": [
    "1048753",
    "u:8b9544e9",
    "upc:5060641131698"
  ],
  "name": "Benjamin Hall Sicilian Lemon Gin",
  "type": "gin",
  "image": "https://cdn.shopify.com/s/files/1/0567/3759/5545/files/MF_BH_023-e1642430849224.jpg?v=1753215282",
  "rarity": 0.3595,
  "firstSeenAt": "2026-03-29T00:29:17Z",
  "firstSeenAtTrackingStart": true,
  "offers": [
    {
      "store": "wowliquor",
      "sku": "upc:5060641131698",
      "name": "Benjamin Hall Lemon Gin – 700ml",
      "price": 29.99,
      "sizeMl": 700,
      "pack": false,
      "url": "https://wowliquordiscounter.ca/product/benjamin-hall-lemon-gin-700ml/",
      "firstSeenAt": "2026-12-20T01:35:42Z",
      "inStockSince": "2026-12-20T01:35:42Z",
      "lastSoldOutAt": null,
      "previousPrice": null,
      "priceChangedAt": null
    },
    {
      "store": "bsw",
      "sku": "862890",
      "name": "Benjamin Hall Sicilian Lemon Gin",
      "price": 44.99,
      "sizeMl": null,
      "pack": false,
      "url": "https://www.bswliquor.com/products/benjamin-hall-lemon-gin",
      "firstSeenAt": "2026-03-29T00:29:17Z",
      "inStockSince": "2026-04-22T07:27:17Z",
      "lastSoldOutAt": "2026-04-18T07:21:50Z",
      "previousPrice": 42.99,
      "priceChangedAt": "2026-10-27T06:44:38Z"
    }
  ]
}
```

### Sold-out listings
Product as above, plus `inStockElsewhere`. Each offer is a store that carried the product and has none now, with its
last price and `soldOutAt` in place of the stock and price-change fields. Stores we no longer track are left out.

### Full price history
`https://spirit.codexwilkes.com/data/skus/<offer sku>.json`: every change we logged for that sku. This is the site's own
file, not part of the versioned API.

## Versions
Within v1, fields and parameters are only added. Anything removed or changed goes to a new v2.
