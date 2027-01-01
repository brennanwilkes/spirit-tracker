# Co-op World of Whisky and Every Wine & Spirits: both failing since 2026-12-31

Written 2027-01-01 19:20 UTC. Times are UTC. **Updated the same day: read the next section first; section 1 is superseded.**

## Update: World of Whisky did not move, its online shop is gone

- The World of Whisky page on the new host is a shell: `ShopCollectionScoped` returns no shop for it at any Calgary address tried, including its own (T2P 3B6).
- Co-op's own site removed its store page (`/locations/world-of-whisky/` is 404), its entry in the store list and the "Shop World of Whisky & Wine" menu item (all
  there on 2026-06-13, per web.archive.org). No closing or moving notice was found. Older text about the shop is still up. **Whether the physical store is open is unconfirmed**; the owner doubts it closed.
- **Done:** `coop.js` now scans all 28 regular branches (`src/CLAUDE.md` §"Co-op"). World of Whisky's categories are kept and fail on purpose, so its listings stay frozen.
- **Owner's decision (2027-01-01):** treat it as a possible outage, ship the 28 branches, **re-check World of Whisky about 2027-01-08**. The owner's browser shows "World of Whisky is
  not available in your current location" for Calgary addresses, and the store list's "World of Whisky / Wine" filter finds nothing.
  Back = `ShopCollectionScoped` lists a shop for `world-of-whisky`; then give `coop.js` the new host, shop id and category slugs. If it stays gone, delete its seven categories:
  `orphan_dbs.js` then marks their listings out of stock and keeps the history. Until then expect `FAILED(7)` and one red `STUCK` run.
- Asked by product id, 627 of 630 of its bottles were unknown to all six branches tried.
- **Every Wine:** still down at the re-check on 2027-01-01 (404 with and without `www`). Re-check about 2027-01-15. Not to be confused with Everything Wine (`everythingwine.ca`, dropped 2026-12-18).

**Short version (original):** Co-op has MOVED to another address on the same platform: fix the adapter. Every Wine's website is DOWN at its web host: treat it as an outage, do not drop it.

| | Co-op World of Whisky (`coop`) | Every Wine & Spirits (`everywinespirits`) |
|---|---|---|
| Last good scan | Dec 31 07:50 (rum and gin once more, Dec 31 20:19) | Dec 31 08:34 |
| First failure | run committed Dec 31 20:05 | run committed Dec 31 20:34 |
| Failed from | GitHub direct and VPN | VPN (direct big runs skip it: `VPN_FIRST_STORES`); home also gets 404 |
| Listings we still show in stock | 730 rows | 158 rows |

Failed scans keep the old listings on purpose, so both stores show stock that may be gone.

## 1. Co-op World of Whisky: moved

**Seen from home, 2027-01-01:**
- `https://shoponlinewhisky-wine.coopwinespiritsbeer.com/` (`BASE` in `src/stores/coop.js`) answers 302 to `onlineshopping.coopwinespiritsbeer.com`; its `/store/...` pages answer 404 "Not Found".
- `https://onlineshopping.coopwinespiritsbeer.com/store/world-of-whisky/storefront` loads, titled "World of Whisky Delivery or Pickup Near Me". Retailer id in the page: `12351` (the main chain is `12350`).
  That is the host the adapter already uses for the main chain (`CHAIN_BASE`).

**Changing only the host is not enough.** Tried with the adapter's own queries, session cookies included:
- `DefaultShop` answers 200 but returns the MAIN CHAIN's shop (`16695792`, retailer 12350), not World of Whisky's.
- `CollectionProductsWithFeaturedProducts` with the old shop id (`16689540`), zone `856` and the old slugs (`n-whiskey-64174`, `n-rum-66987`, `n-gin-88900`) answers 200 with **0 items**.
- The storefront page mentions zone `857` and postal code `T2C5E1`. Its shop id and category slugs were not in the HTML I searched. They probably show in the page's own `/graphql` requests (browser network tab).

**To do:**
1. Find the new shop id, zone, category slugs and subject ids. Check whether the query hashes still work (the two tried above did not error).
2. Update `coop.js`. All categories fail together: the `chain-*` ones refuse to run until the World of Whisky ones have been scanned in the same run.
3. **Beware the 0-item answer:** it is HTTP 200, so a half-done fix looks like an empty shop. It must fail, never empty the store.
4. Category URLs decide the data file names (`dbFileForCategory()`), so new URLs make new files, and the old files get flipped to removed by `orphan_dbs.js`. Product URLs change as well. Confirm that stock, price
   history and first-seen dates carry over, and that the move does not send "new bottle" or "back in stock" emails for the whole store.
5. Listings keyed `u:` are hashes of the URL and lose their links when it changes. Relink old to new by identical name; precedent: root `CLAUDE.md`, "A store moving its product URLs re-keys every `u:` listing".
6. Check that prices match the last good scan on a sample of bottles, in case the shop's price zone changed.

## 2. Every Wine & Spirits: site down

**Seen from home, 2027-01-01:**
- `https://everywine.ca/` answers 200, but the page is a 1.3 KB stub that forwards to `/cgi-sys/defaultwebpage.cgi`: the hosting company's "Default Web Site Page. SORRY! If you are the owner of this website,
  please contact your hosting provider".
- `/product-category/whisky/` and the product feed `/wp-json/wc/store/v1/products` answer 404. `www.everywine.ca` was not examined beyond a 200.
- Not a block and not an adapter bug: the shop is not being served. Why (lapsed hosting, a move, a closure) is unknown.

**To do:**
1. Re-check `https://everywine.ca/wp-json/wc/store/v1/products?per_page=2`. If it returns products, nothing needs fixing and the next run heals it.
2. If still down, look once for a new site or news of a closure.
3. Keep the adapter and set a re-check date, about 2027-01-15 (owner's rule: an outage is not a drop). Drop it only if it has clearly closed, with a row in `docs/dropped-stores.md`.
4. Ask the owner whether to hide its 158 listings meanwhile. The store-status "!" flag (`docs/handoffs/store-status-flags.md`) is not built.

## Rules and testing

- Test scrapes go to a staged copy, never `.worktrees/data`: `DATA_DIR=<stage>/data/db REPORT_DIR=<stage>/reports node bin/tracker.js --stores coop` (the stage also needs `data/sku_collisions.json`).
- Expect a red tracker run with ` | STUCK(n)` once a store has failed for 20 hours. That is only the alarm; the run's data still ships.
- The owner commits and pushes. No AI attribution lines. Do not touch `docs/handoffs/email-triggered-scrapes.md` or the newsletter pipeline: another session is on it.
- Read first: `src/CLAUDE.md`, `docs/writing-store-scrapers.md`, `src/stores/coop.js`, `src/stores/everywinespirits.js`.
