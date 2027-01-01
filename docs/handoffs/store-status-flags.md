# Store status flags: "!" and "?" on stores that need a caution

**Status 2027-01-01: "!" built (not yet live), "?" rule settled and measured but not built.** The December idea (five hand-set flags) is replaced: the owner wants
only flags an automatic signal can back up. Shipping and "known bad data" are dropped, since both need hand-kept lists.

## "!" = we cannot read it (built)

- A shelf (one store category) not read cleanly for 48 h. Failed and guarded scans both count: `data/db_last_scraped.json` keeps the old time for each.
  Not 24 h: most stores are read twice a day, so one failed run and retry already makes 24 h.
- The store gets the "!" (stores list, filter dropdown) when a quarter of its in-stock listings are on such shelves. Its page shows a banner for any frozen shelf.
  Item pages mark each frozen listing with "last checked <day>". Label only: prices still count as cheapest (owner).
- Item chart: unread days are dashed, same style as the flicker dashes; the tooltip says "not checked that day". Past outages from 2026-01-20 are in
  `tools/lib/old_scrape_gaps.json` (from the commit history; stores whose files were only left behind by a changed address are left out). New ones go to
  `data/db_scrape_gaps.json` under the db file name. `#/stats` still uses its own store-level list (`OLD_GAPS`) plus the store keys of that file.
- Code: `tools/build_store_status.mjs` (run by `pages.yaml`) writes `viz/data/store_status.json`; `viz/app/store_status.js` reads it.

## "?" = it lists bottles it may not have (to build)

Ground truth from the owner: John B (Benromach 2001, OMC Scapa, Laddie 16 listed but not on the shelf) and Crown Cellars (sold a bottle it did not have) are bad; BSW always delivered.

| Test | Result |
|---|---|
| A. Almost nothing sells out at a large store (12 days from 2026-12-20) | 0 sold: Borderline (2,483), CLB (2,208), John B (613), Liquor Ex Outlet (425), Evolution (413). BSW 97 of 3,374, Crown 60 of 2,553 |
| B. Liquor Connect lists the store for the code (60 random in-stock codes a store, 2027-01-01) | CLB 0%, Borderline 5%, then Horseman 18%, Every Wine 20%, Liquor Bank 27%, Lime 28%; Crown 52%, BSW 67%, KWM 68%, Craft 78% |
| C. The site's own stock count, Crown only (300 random in-stock listings) | 72 show 0 and 75 show a negative count, all with Add to Cart: 49% |

- Rule: A and B (under 10%) together, or C. John B is BC, so B cannot be run there and A alone must decide: wait for about 90 days of history (2027-03-20).
- Rejected: few price changes (Borderline made 919 and passes), sell-outs in clumps (our own outages and launch day look the same).
- B is a name match, and a store can buy under another licence, so never use it alone.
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
