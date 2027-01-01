# Horseman Liquor: its web catalog broke on 2026-12-20, back since 2026-12-31

**BACK (recorded 2027-01-01).** Three big runs in a row read the full catalog (2026-12-31 19:50, 2027-01-01 07:49 and 19:49 UTC) with no failures: 429 bottles in stock.
It is live data again: the first run found 3 new bottles, 2 sold out and 2 new prices. Same site, same adapter, no clean-up needed: do NOT run the clear script below.
Around 2027-01-15, check that it still reads cleanly, then close this. Everything below is the history of the outage.

Written 2026-12-22, verdict changed 2026-12-23. **Status: adapter KEPT, not dropped.** Listings left frozen (owner, 2026-12-24); re-check 2027-01-15.

## Verdict

The store's side broke, not our scraper, and it may be temporary (three days old, over Christmas). So do not drop it yet.

- **Healthy for two months:** scrapes on 10-30, 11-06, 12-12 and 12-18 found 432, 430, 429 and 428 bottles, nearly all at the same urls.
- **Then it collapsed:** 6 feed pages at 12-20 08:16 UTC, 2 pages at 20:14, 1 page since. The newest product in the feed was created
  12-19 18:14 UTC, before our first live scrape (12-20 01:13), so the store's sync had already stopped creating products.
- **The store's own site agrees:** its search finds no Jameson, and "bacardi" returns ten copies of a Zacapa (2026-12-23).

## Decision (owner, 2026-12-24): leave it frozen, look again 2027-01-15

Do not clear the listings and do not drop the store for now. Its 428 listings stay live at launch-day prices, and each big run logs three harmless
`Empty scan` failures for it. The gradual drain may mean the store is moving to a new site: look for a new address before deciding. The clean-up in
"Do this" is on hold; the script is ready if the owner changes their mind.

## Update 2026-12-23 21:50 PST: the catalog is now empty

- `/products.json` holds 19 products in total (tonic water, gift bags, one tequila; none created after 12-05). It used to stop at its 25,000 limit.
- The `spirits` collection we scrape holds one product, a gift card. None of our 428 listings is in it, and 6 of 6 more sampled pages return 404.
- So every big run now throws `Empty scan` for all three categories (FAILED) and sends Horseman to the retry run, until the listings are cleared.
- An emptied catalog could be a clean re-sync or a closed web shop. The verdict stands: keep the adapter, clear the listings, look again 2027-01-15.
- Cleanup script, tested on a staged copy: `audit/horseman-2026-12-23/clear_stale.js <dbDir>` (local). After it, an empty scan passes and
  rewrites nothing, and a simulated full return restored all 428 with no new or re-keyed rows.
- When the store returns, its restored bottles can fire "back in stock" alerts.

## Do this

1. Keep `src/stores/horsemanliquor.js`.
2. In the data worktree, mark all 428 listings as `removed` with the script above (none is in the feed any more).
   A hand commit on `data` sends no emails, because the email pack only compares a run with its parent commit.
3. The listings then come back by themselves: with fewer than 25 live, the guard no longer blocks the category, and `merge.js` restores old rows by
   url or by code (offline test: 428 of 428 on the same urls, 413 of 428 if every url changes).
4. Look again around 2027-01-15. Still broken: drop it (delete the adapter and its `index.js` lines, keep `viz/app/stores.js` and the logo, add a
   row to `docs/dropped-stores.md`).

**Emails, if it is ever dropped through a normal run:** an out-of-stock rule with "Across market" off fires per store, so every visible Horseman
bottle a rule matches (411) can alert, not only the bottles gone from every store (22). Recent big runs emailed 3 people.

## Why it matters now

All 428 listings still show as live at launch-day prices, but the products are gone.

- **11 of 11 sampled listings return 404** (2026-12-23, random across whisky, rum and gin). Two others did the same the day before.
- On the site, Horseman is the **cheapest store for 27 bottles** and the **only store for 24** (24 and 22 on a recount 2026-12-23). All are probably wrong.
- New-listing report lines still say "Cheaper at Horseman Liquor" (2026-12-23 run).

## What went wrong at the store

The collection we scrape, `spirits`, is being emptied:

| Big run (UTC) | Products in feed | Whisky kept (of 269) | Rum (of 110) | Gin (of 49) |
|---|--:|--:|--:|--:|
| 12-21 07:50 | 202 | 41 | 13 | 16 |
| 12-21 19:51 | 155 | 37 | 13 | 16 |
| 12-22 07:48 | 92 | 19 | 7 | 8 |
| 12-22 22:12 | 57 | 11 | 2 | 7 |
| 12-23 07:48 | 39 | 10 | 2 | 5 |

The store's till software deletes and re-creates its web products, and it seems to be stuck at the end of the alphabet. Four pages of
`/products.json`, covering 2026-10-22 to 2026-12-19, held the **same 108 products** (W to Z), up to three copies each on a page. Only 10 of our 428
bottles are among them.

**So there is no better feed to switch to.** Also tried on 2026-12-23:

- **Store search:** no results for Balvenie or Jameson. "Bowmore" returns copies of a Dalmore.
- **Sitemap:** 79 product files. The six opened showed W to Z products first and last.
- **`/collections/spirits.json`** still says 1,393 products, which is wrong.

## How to tell it is fixed

Fetch `https://www.horsemanliquorstore.com/products.json?limit=250&page=1` (newest first, with real product codes and prices). If it is full
(250 products) with whiskies from across the alphabet, the store has fixed its sync. The endpoint answers 429 after a few quick requests, so wait 10 seconds between them.

## Alarm for guarded categories (built 2026-12-23)

A category with no clean scan for 20+ hours now adds `STUCK(n)` to the data commit subject and turns the tracker run red as its last step. See
`docs/ci-and-run-observability.md`.

## Done when

No stale Horseman listing is live on the site, and the 2027-01-15 check has decided keep or drop.
