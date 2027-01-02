# Link before save: the fast lane must run the linker before it commits or emails

Written 2027-01-02. **Status: built, dry runs on GitHub green (12 of 12 as the full linker). On branch `link-before-save`; live once the owner merges it into `main`. Then: "Next: make it faster".** Background: `email-triggered-scrapes.md` §"As built". Code: this repo, and the Worker in `~/spirit-tracker-api`.

## The rule (owner, 2027-01-02)

- "we cannot send out alerts without linking because the alerts will be wrong. we must link that is critical"
- "NO! You cannot save the data without linking"
- "I need to be 1000% clear. Data commits and email alerts MUST be accurate. No 'well we dont know this yet' at all. They must be 100% accurate, and precise. All the data, 100% of the time"

- Clarified right after: "if the linker itself cannot match the bottle thats fine. Thats accepted. But we need the precisely same accuracy as the regular scrape"

**Acceptance test: a fast lane save and its alert are exactly what a regular scrape would have saved and sent for the same shop data.** Same scraper, same linker, same model, same bar, same decisions. A bottle the linker judged and could
not match is saved and emailed as its own product, as in a regular scrape. A bottle the linker has not judged is never saved or emailed.

So no fast lane commit and no alert may hold a new bottle that has not been through the linker. The listing and its link go into the **same commit**. "Save first, link after" was proposed and rejected. Leaving claims out of
the email (the `unlinked` mark, shipped hours earlier) was also rejected as a fix: an unlinked alert is wrong by definition.

What not linking breaks: "new to market" / "gone everywhere" / "best price"; shortlist alerts (a starred bottle under a new code is not recognised, and does not alert later either); hidden products (hides spread through links, so a
hidden flavoured whisky under a new code can email); rarity (no score). A known code joins its group by itself, without the linker.

## As built

1. `scripts/fast_lane.sh sightings|scan` writes into the worktree and commits nothing when a listing is new and its code is in no link group with another listing (`tools/new_listings.js`; the rule for "new" is the one
   behind first-seen dates, `tools/lib/listing_keys.js`). It answers `needs_linker=true`. Sold out, back in stock, a price change and a known code go on at once, as before.
2. `.github/actions/linker` sets the linker up from the caches `cron_tracker.yaml` fills. Without the linker the job fails.
3. `fast_lane.sh save` → `scripts/link_new.sh`: the last full run's `index.json` plus the worktree's rows, linker v2 on the new listings, links into `data/sku_links.json`. Listing and link go into one commit, with a
   `linked-before-save:` line.
4. `build_email_event_pack.js` throws when a fast lane commit holds a new listing that is not on that line. The `unlinked` mark is gone from it.
5. Linker fails: no commit, no email, red job. The job starts itself again with the same sightings, up to 4 tries in all. A failed scan is tried once more; after that the next regular scrape has it.
6. `hot_pages.yaml` sets the linker up between the check and the scan, only after a find.
7. `ship_data.sh`: a commit that links a bottle waits for the site deploy before it alerts, because the page's own link file is only as new as the last deploy.
8. Full runs publish their title vectors (Release `linker-vectors-latest`), so the fast lane reads only new titles. Missing file = slower, same answer.
9. Repeat alerts: the email job now replays recent fast lane commits into the price history, index and rarity (`tools/refresh_release_files.sh`).

**"Judge only the new bottles" was not exact.** In batches of 4, 1 of 60 got another answer: a full run also judges the other recent unlinked listings, and those compete for the same group. So `pairs.mjs --only` also judges the recent
unlinked listings found among the candidates, two steps out.

**Left out on purpose:** the old ranker's step. In 89 regular runs since linker v2 went live it made 1 link, and none touched a new listing.

**Also fixed:** when two runs overlapped, the alert pack took the run's own sold-outs for repeats of themselves and dropped them (`09ca7002fe`: 0 alerts, 4 with the fix).

## Tests

All against what a full run decides on the same data, on the laptop, 2027-01-02:

| Test | Result |
|---|---|
| 255 recently linked bottles, judged 2 at a time | same answer for all 255 |
| 23 new listings from 6 past scrapes, replayed | same links for all 23 |
| Real scan of Keg N Cork with 3 bottles forgotten | found, linked and packed; same as the full linker |
| Craft Cellars with 3 bottles forgotten, made-up sightings | 2 linked, 1 not; same as the full linker |
| Linker broken | job fails, no commit, nothing to send |
| Back in stock, no new listing | saved in 0.4 s, no linker |
| Alert pack for an old fast lane commit with an unjudged bottle | refused |
| Index of a regular run | byte for byte the same as before |
| Rarity rebuild with the code that made the published file | same scores for all 8,709 bottles |

Linking took 42-50 s. `check_push_merge.js` and `check_kept_rule.mjs` pass.

**Dry runs on GitHub, 2027-01-02, from the branch:** Keg N Cork, Craft Cellars, Sierra Springs (VPN), Crown Cellars (VPN): green, 12 of 12 forgotten bottles got the same answer as the full linker. Highlander failed only in the test
tool (no bottle in stock with exactly one link). Not yet seen on GitHub: the in-job scan of `hot_pages.yaml`, the restart after a failure, the real push + email of a linked bottle.

Once the new pack is on `data`: remove `unlinked` from the API's `types.ts`, `validate.ts` and `index.ts`.

## Next: make it faster (owner, 2027-01-02)

Owner's targets: linking ~15 s, save to email ~15 s, Crown Cellars 10 min at most when quiet and 2-3 min after a newsletter, Sierra Springs and Color de Vino faster ("SSL and color de vino definitely drop Springbank"), and better
answers for "listed sold out a day before" and "newsletter before the drop". **Ruled out: asking Shopify shops more often than now (every 10 min).** "Definitely worth doing": a cheap "anything new?" question for Crown Cellars.

Measured (GitHub, seconds):

| Step | Time |
|---|---|
| Hand-off to GitHub, job start, checkouts | 5 + 4 + 6 |
| Scraper's rule on a seen bottle | 3 |
| Linker setup | 14-26 |
| Linking | 76-121, of which 45-62 is encoding all titles (gone once a full run has published `linker-vectors-latest`), the title reader 9-23 |
| Full scan | Keg N Cork 39, Craft Cellars 76, Sierra Springs 88, Crown Cellars 323-382 |
| VPN connect | 10-21 |
| Deploy + email, from dispatch to sent | 46 |

Detection now: Shopify one question per 10 min (really 11: `next_at` lands just after a minute tick); other shops a sweep per 15 min; Crown Cellars only 10 known bottles, page by page, 15 requests about once an hour, never new ones, so a quiet
new bottle waits for the small run (up to 3 h 23 min + the run). Real Shopify finds averaged ~7 min; a few took 11-27 min, all with the watcher before `49d788a`: it looked at 5 changed products per check and left the rest for the next one, 11 min later. Now the rest waits 1 min (`ASKS` in `quiet.ts`). Likely cause; confirm on new finds.

Ideas, none built:
1. **Crown Cellars, one request:** `POST /ajax_request?action=render_product_only`, `cid=21&sort_by=product_id-desc&page=1` = the 20 newest spirits with price and stock (tested from home: HTTP 200, 0.4 s). New bottles only: a restock keeps its old
   id and place. `/category/spirit/21` is a 404, so other sort orders are still to be looked up. Armagnac and vodka share the list: ask per scraper `cid` list, or compare ids with the last look. It costs fewer requests than the 15 now.
2. **No full scan before the save at shops that are not on Shopify.** The find already has price, code and stock, so save just that bottle through the shop's own scraper (as `kept_by_scraper.mjs` does), alert, then scan.
   Saves 88 s at Sierra Springs and 323 s at Crown Cellars, and is most of the 12 min after a newsletter.
3. **WooCommerce, one request for the whole shop:** `wc/store/v1/products?orderby=modified&order=desc&per_page=50` works at Sierra Springs and Color de Vino (1 and 6 s; the silversprings host tried was wrong). It may show restocks as well as new
   bottles, and could replace the two requests per sweep. To prove: does a restock or a sale move a product to the top?
4. **Sweep more often without more requests per shop:** once 1 and 3 need one request instead of 2-15. The VPN connect is then the main cost of a short interval; a longer-lived job avoids it.
5. **Linking:** with the vectors there it took 32 s on the laptop (4 threads, 3 bottles): index, titles and texts 4, encoding 3, pairs 4, scoring 20 (title reader 9, of which nearly all is the neighbours' pairs), writing links 1. Publish the title reader's answers with the vectors (the full run already reads the neighbours' pairs), and set the linker up while the shop is being asked.
6. **Email from the same job:** the alert waits for the site deploy only because the page's link file is older. Give the page the new link along with the fresh rows, build the pack in the fast lane job, and fetch its files while linking.
7. **Sold-out page seen a day before:** link it when it first appears and keep the answer, so nothing waits for the linker when it goes on sale. Sold-out pages are still never saved.
8. **Newsletter before the drop at shops that refuse the Worker (Crown):** nothing watches after the one scan. Ask through the VPN for a while after a mail.

## Checks still open

- **First sweep on `7c023e9754`: done 07:09 UTC, green in 3 min 33 s.** 43 of 44 Barnet shops answered through the VPN. Liquor On McLeod gave an empty list, its known around-midnight fault (`CLAUDE.md` §"Overnight empty catalogs"), and
  is asked again after an hour. No scan was started. From the next sweep on: the quick shops are read first (the first run had no memory of which those are), and a higher count starts a scan. Watch whether a partial midnight list
  followed by the full one starts a needless scan.
- Liberty's Zacapa XO and Matusalem 23 show as "hot new" in every sweep: the shelf its scraper does not read (`email-triggered-scrapes.md`, Open item 5).
- **Full run at 07:25 UTC (`f08aa16a83`): green, 205 events, one serious fault (next section).** As expected: every Liquor Barrel and Legacy AB price and code (Sheringham Beacon is `826172`; the `816747` noted before the run has not been
  explained); Willow Park's wines are out; no bottle both sold out and landed at one store; `shelves` are published (null for shops whose scraper reads the whole shop) and the quiet checks logged no error in the first minute after the deploy.
  Failed: Co-op World of Whisky (offline, known) and Liquor On McLeod (midnight, known).
- Not yet seen on GitHub: the sweep's in-job scan, and the direct alert route (`site_has_it`).
- Started by the last session and maybe still running: `mon.sh` (failed runs, next full run). It reports only to that session.

## Owner's standing rules for this work

- The store's own scraper decides what is saved; no word, name, price or store lists; root causes, no patches. Say plainly when something is wrong by design instead of softening it.
- Keep requests to shops low: one small question first. Full and small scrapes stay the backbone. Target: 50% or more of drops lasting 10 minutes.
- The owner commits, pushes, and runs migrations. Give short separate command lines with only your own files (other agents' `docs/*` changes are in the same tree). No AI attribution lines.
- Cloudflare: only the `cloudflare-personal` connector, read-only. Never the work one.
- Runs that can send alerts need the owner's OK. `check_kept_rule.yaml` saves and sends nothing.
- No Shopify requests from the home IP. One heavy job at a time on the laptop, few threads at night.
- The VPN step looking stuck on GitHub is a display bug: never cancel for it.
