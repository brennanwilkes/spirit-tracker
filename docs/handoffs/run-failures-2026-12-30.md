# Run failures, 2026-12-30: Borderline Bottles

Start here. One store needs work (Borderline); the other two failures in the same run are known. Times are UTC.

**Resolved 2026-12-30 20:14.** Fix `dc2191590e` confirmed by direct run `52826746090` on a US runner: 1,641 whisky, 466 rum, 377 gin, nothing failed or guarded.

- From the owner's laptop (Canada), with the scraper's headers: page 1 of `wiskey-2` gave 250 products plain and with `country=CA`; with `country=US` it gave 3 (prices in USD), the same count the runners get.
- Not an IP block: runner `3.42.157.118` got the full list on Dec 21 20:04 and the near-empty one on Dec 27 20:08. The change falls between Dec 25 20:06 and Dec 26 08:07.
- VPN address `212.104.215.131` got the full list six times (Dec 26 to 28), then 429 three times (Dec 29 to 30), with Horseman also 429 in those runs.
- Fix: `country: "CA"` in `borderlinebottles.js` (adapter option in `shopify_collection.js`). The sections below are the state before the fix.

**Trigger:** run 52702822181 (07:25, big, direct) ended red. Only its last step failed, the alarm "Alarm on categories stuck behind the mass-removal guard". Its data, deploy and emails all went out.

## Borderline Bottles: neither route gets the full catalog now

| Period | Direct (GitHub runner) | Over the VPN (retry run) |
|---|---|---|
| Dec 24 to 25 | full: 11 pages, 1,640 whiskies | not needed |
| Dec 26 08:07 | whisky empty (0) | full: 1,641 |
| Dec 26 20:05 to Dec 28 20:10 | HTTP 200 but 3 products in `wiskey-2`, 7 in `spirits` | full every time |
| Dec 29 08:10 to Dec 30 08:05 | same 3 and 7 products | **HTTP 429, all 3 retries** |

- Last clean scan: **2026-12-28 20:23** (`data/db_last_scraped.json`). The guard kept the old listings, so the site shows Borderline as it was then, and alerts can still say "Cheaper at Borderline Bottles".
- The store's `/collections.json` still counts 3,792 products in `wiskey-2` and 9,489 in `spirits` (Dec 30 08:10), so the catalog was not deleted.
- From the owner's laptop (Canada): `/collections.json` answered once, then `/products.json` got 429. About 11 h later a single request to `/collections/wiskey-2/products.json` got 429 at once, `retry-after: 60`,
  body `local_rate_limited`.

**Best guess, not proven: the store shows visitors outside Canada a near-empty catalog.** The four runner addresses checked are all in the US and the VPN exit is in Canada, which fits the table. Shopify can
publish different products per country. The 429 on the VPN is probably the shared-address limit that already put five other Shopify stores in `DIRECT_FIRST_STORES` (seen from Dec 28).

**To test, cheapest first, one request at a time with minutes between them:**
1. Does a US address get the full list when it asks as Canada (`?country=CA`, or the cookie `localization=CA`)? If so, the fix is small and direct runs work again.
2. Does another Canadian VPN address get through? Secret `PROTONVPN_WG_CONF_FAST` (Vancouver, CA#927) is saved and has never been used. Agree this with the drop-pipeline work, which plans to test it on Friday.
3. Does it pass on the current VPN at a slower pace, or as the only Shopify store in the job?

If only a Canadian address works, the store belongs in `VPN_FIRST_STORES` (`.github/workflows/cron_tracker.yaml`), but only once the VPN stops getting 429.

**Also check:**
- The retry fires only for FAILED stores. Whisky (2 of 1,641) and rum (1 of 466) were only GUARDED; it was gin finding 0 that made the store FAILED. If gin had found one bottle, would any retry have run?
- The alarm itself worked: its 20 h clock restarts at each clean scan, so it counted from the first guarded run after Dec 28 20:23.

**Do not:** lower or bypass the mass-removal guard, mark the listings removed, or drop the store. The catalog is still there.

Code: `src/stores/borderlinebottles.js` (collections `wiskey-2` and `spirits`, filtered by `ptype:` tag), `src/platforms/shopify_collection.js`, `src/core/http.js` (429 handling), `src/main.js` (guard and alarm lines).

## Known, no work needed here

- **Liquor On McLeod:** empty or partial around local midnight on both routes, fine in the daytime run (root `CLAUDE.md`, "Overnight empty catalogs"). Last clean scan Dec 29 21:05.
- **Horseman Liquor:** BACK since 2026-12-31 (429 in stock). Before that: 0 products since Dec 23. The owner chose to leave it frozen; re-check due about 2027-01-15 (`docs/handoffs/horseman-liquor.md`).

## Rules

- All Shopify shops share one 429 limit per address, so do not probe in bursts.
- The owner commits, pushes and starts workflows. Any job that uses the current VPN key must join the `tracker-cron` queue (`docs/vpn-setup.md`).
