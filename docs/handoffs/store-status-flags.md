# Store status flags: "!" and "?" on stores that need a caution

**Status 2027-01-01: "!" and "?" live; live check DONE (owner).** The December idea (five hand-set flags) is replaced: the owner wants
only flags an automatic signal can back up. Shipping and "known bad data" are dropped, since both need hand-kept lists.

## "!" = we cannot read it (built)

- A shelf (one store category) not read cleanly for 48 h. Failed and guarded scans both count: `data/db_last_scraped.json` keeps the old time for each.
  Not 24 h: most stores are read twice a day, so one failed run and retry already makes 24 h.
- The store gets the "!" (stores list, filter dropdown) when a quarter of its in-stock listings are on such shelves. Its page shows a banner for any frozen shelf.
  Item pages mark each frozen listing with "not updated since <day>". Label only: prices still count as cheapest (owner).
- A store we stopped tracking also gets the "!", "Not currently tracked" (2027-01-01): listings on file, none in stock, no shelf read for 48 h (`untracked`). By rule, no names:
  Sherbrooke, Everything Wine and High Point today. It clears by itself after a relaunch. No date, because `db_last_scraped.json` has the day they were switched off.
- Item chart: unread days are dashed, same style as the flicker dashes; the tooltip says "not checked that day". Past outages from 2026-01-20 are in
  `tools/lib/old_scrape_gaps.json` (from the commit history; stores whose files were only left behind by a changed address are left out). New ones go to
  `data/db_scrape_gaps.json` under the db file name. `#/stats` still uses its own store-level list (`OLD_GAPS`) plus the store keys of that file.
- Code: `tools/build_store_status.mjs` (run by `pages.yaml`) writes `viz/data/store_status.json`; `viz/app/store_status.js` reads it.

## "?" = it may not have every bottle it lists (built)

- **No store is named in the rules and no verdict is stored.** `tools/build_store_status.mjs` works it out at every deploy (`doubts`), so a mark comes and goes by itself. Stores with 300+ bottles, either of:
  1. **still**: under 3% of listings changed in any way (arrival, sell-out, return, price) in 45 days. Works in both provinces. Time a store was unread never counts.
     Replayed over 28 stores to 2026-12-24: only CLB ever fires (0.1%); next lowest 6.6%. Most launch stores can first be judged about 2027-02-03 (John B: 0 sell-outs in its first 12 days).
  2. **unconfirmed** (Alberta): an estimated 600+ listings that Liquor Connect does not show the store carrying, and under half of its rare bottles (1-5 outlets) confirmed.
- **Liquor Connect answers:** `tools/pull_liquor_connect.mjs`, nightly big run only, about 40 requests, 90 s at most; `data/liquor_connect.json` (data branch). Each answer is about a product
  code and covers all stores, so it is not on the listings. Asked again after 30 days, ignored after 60: if the site stops answering (`WARN: Liquor Connect` in the run log) marks of kind 2 fade.
- **Adding a store:** one line in `viz/app/stores.js`, `liquorConnect` (start of its outlets' names there, `[]` if none), required for Alberta by `tools/check_store_registry.mjs`.
- Shown as an outlined "?" in the stores list, filter dropdown and item rows, and in the circles of the `#/stats` Stores tab (with "!"; label only, positions unchanged); the store page says why. "!" wins when both apply. Label only.

| 2027-01-01 | Confirmed | Rare confirmed | Est. unconfirmed listings | Mark |
|---|---|---|---|---|
| Borderline | 4% | 0 of 61 | 2,390 | ? |
| CLB | 0% (no outlet of that name; none matches its shelf) | 0 of 65 | 2,210 | ? (by rule 1) |
| Lime | 34% | 5 of 49 | 1,240 | ? |
| Crown Cellars | 67% | 19 of 53 | 840 | ? |
| BSW | 78% | 55 of 94 | 730 | no |
| Sierra Springs | 59% | 3 of 16 | 410 | no |
| ZYN | 73% | 13 of 28 | 330 | no |

- Ground truth from the owner: John B (Benromach 2001, OMC Scapa, Laddie 16 listed but not on the shelf) and Crown Cellars (sold a bottle it did not have) are bad; BSW always delivered.
  The numbers of rule 2 were picked knowing this, and Crown is its closest call.
- Rejected: Crown's own stock count (49% at 0 or less, but the negatives are everyday bottles such as Lagavulin 16 at -40: bookkeeping, and no other store shows one); few price changes alone
  (Borderline made 919); sell-outs in clumps; almost no sell-outs in 30 days (also fired at BCL and Willow Park) or 90 days (never fired).
- Scripts and raw answers: `audit/stock-trust-2027-01-01/` (local).

## How to tell that a store's stock is not real

These checks use our own data and need no requests to the store. CLB is the worked example.

1. **Casks made for another store.** List every bottle whose name at its own store says it is that store's cask, then look for the same code elsewhere.
   On 2026-12-24 there were 47 such codes, and CLB was the only other store listing any:
   - `873566` Berrys Inchgower 2009, KWM's cask. CLB's own title says "Kwm". $126.55 against $154.99. Gone from CLB on 2026-09-28.
   - `885691` G&M Bladnoch 1988 cask 2107, KWM's cask. $1,139.72 against $1,399.99. Gone from CLB on 2026-09-28.
   - `103980` First Edition Dailuaine, Willow Park's cask. CLB's own title says "Wp". Still listed at $162.22 against $189.99.
   - `898522` Whisky Sponge Craigellachie 2003, still listed at $199.33. The owner says it is a KWM exclusive; our data does not label it as one.
2. **Sell-outs that come in lumps.** Real shops sell a few bottles most days. Between 2026-06-20 and 2026-12-15, 341 of CLB's 2,550 bottles went out of
   stock, 286 of them on four days (08-30, 09-14, 09-23, 09-28), and none of those came back. The busiest day at BSW, KWM, Tudor, ARC, Lime and
   Canadian Liquor held 3-7% of their sell-outs. A raw "share ever sold out" hides this: CLB's 13% looks slow but normal.
3. **Wholesale store lists.** The October Liquor Connect data (`audit/store_hunt/r4_imp/stores_by_sku*.json`, local) shows which stores carry a code. No
   store named CLB is on any of its 2,308 codes. Weak by itself: a store can be licensed under another name.

4. **A catalog copied from a government or wholesale list.** Signs: every product in stock with the same cart limit, photo names from the source
   (`bcldb_sku_…`), names equal to BC Liquor's. Edgemont, North Vancouver (not tracked) shows all three: 5,471 of 5,471 in stock at 9,999.

For Imperial King the wholesale lists point the other way: 42 codes at its two licences, much the same shelf as its site. The doubt there is whether
the store runs the site (`docs/dusty-store-hunt.md`, "Imperial King, second look").

A store that orders bottles in on demand would also look like check 2. Check 1 is the one that cannot be explained that way.
