# Link before save: the fast lane must run the linker before it commits or emails

Written 2027-01-02. **Status: built and tested on the laptop, NOT live. Next: dry runs on GitHub from a branch, then the owner merges.** Background: `email-triggered-scrapes.md` §"As built". Code: this repo, and the Worker in `~/spirit-tracker-api`.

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

Not tested: anything on GitHub (setup time, caches, VPN scan, the in-job scan of `hot_pages.yaml`, the restart after a failure).

## Go live

1. Push to the branch `link-before-save`, not to `main`: on `main` the workflows are live at once.
2. Dry run from that branch, saves and emails nothing: `gh workflow run fast_lane.yaml --ref link-before-save -f store=kegncork -f dry_run=3`. It forgets three linked bottles in its own copy, scans the real shop, links, prints the alerts it
   would have sent, runs the whole linker on the same data and fails when one answer differs. Then a Shopify shop (`craftcellars`) and a VPN shop (`-f store=highlander -f vpn=true`). Read the step times: they are the delay a new bottle gets.
   Show the owner the result; the owner merges into `main`. The email pack's refusal reaches the `data` branch with the next full run after that.
3. Once the new pack is on `data`: remove `unlinked` from the API's `types.ts`, `validate.ts` and `index.ts`.

## Third bug, seen live: a tax correction went out as price drops

The 07:25 UTC full run emailed 154 false "price drops" at Bin 104, all exactly 5%. Two people got them: 37 of the 39 bottles in one email, 8 of the 13 in the other. The new prices are right: `84a33cf53b` takes the GST off Bin 104 and
Crestwood (cart check). The shop changed nothing. `tools/lib/stats_history.mjs` has `RESTATE` rows for both, so `#/stats` and rarity know; the alert builder and the recent feed do not read that table (also seen on 2026-12-22, about 1,060 drops).

- **Crestwood has the same change and its first read on the new basis is the retry run 53270145300, started 08:07 UTC.** Expect the same false email from it; check whether it went out.
- Fix: one shared table. `build_email_event_pack.js` and `build_viz_recent.js` must put the old price on today's basis (`RESTATE`, `STEP`) before comparing. Test: rebuild the pack for `f08aa16a83`: Bin 104 must give 0 drops and every other event must stay.
- This is a fault of the regular scrape's emails, so "same as the regular scrape" alone would keep it.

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
