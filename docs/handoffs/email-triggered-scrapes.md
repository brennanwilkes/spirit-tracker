# Email-triggered scrapes

**2027-01-02: a new bottle is linked before it is saved or emailed. Built, not live yet: `link-before-save.md`.**

Written 2026-12-22, researched further 2026-12-23. **Status: built and deployed 2026-12-23, waiting on the mail alias and a Gmail filter (see "As built"). Everything from "The idea" down is
background from before the build; where they differ, "As built" wins.** The
base plan is `~/spirit-tracker-api/EMAIL_TRIGGER_PLAN.md` (July 2026, not committed). This file says what has changed since.

## As built, 2027-01-01 (this section wins over the design below)

Benchmark: Springbank 12 CS at Craft Cellars, 2026-12-29 (linked in the mail, page a 404 for 63 min, on sale ~3 min). Replayed offline end to end; not yet seen on a real drop.

1. **Watcher** (API repo `src/drops/`, every minute): reads the mail, follows each link, looks at every linked bottle we do not have in stock once a minute for 6 h. Wine is dropped after one look.
2. **Hand-off** (`handoff.ts`): a bottle coming in stock gets a `drop_handoff` row, retried every minute until GitHub accepts it. It carries the price and time SEEN, so a bottle that has sold out meanwhile
   is still saved. Every newsletter also gets one store scan; after a drop, scans every 15 min for 2 h, then hourly to 24 h. A shop that answers 403 goes through the VPN.
3. **Fast lane** (`fast_lane.yaml`, `scripts/fast_lane.sh`; outside the `tracker-cron` queue, one queue per store, one for the VPN): `tools/apply_sightings.mjs` writes the bottles that the store's own scraper would keep (`tools/lib/kept_by_scraper.mjs` runs the scraper on just those bottles; no second set of rules), commit `run: <ts> | EMAIL: <Store>`,
   push, deploy, alert; then a scan of the whole store, same path. A failed scan is tried once with the other egress. Only Shopify pages give a price; for other shops the scan is the save.
4. **Merging** (`tools/push_data_commit.js`, used by `run_daily.sh` too): listing by listing, other run's tip as first parent. Test: `node tools/check_push_merge.js`.
5. **Site**: the deploy replays `| EMAIL: ` commits of the last 4 days into the price history and `index.json` (`build_viz_sku_cache.js --replay-only`, `patch_index.js`); the next full run does the same first.
6. **Alerts** (`scripts/ship_data.sh`): dispatches retried, sent for the run's own commit, queued (`queue: max`). A fast lane save goes straight to the Worker first (`tools/tell_site.mjs` -> `/fresh`, table
   `fresh_rows`, kept 15 min) and the site adds those rows to its own list (`viz/app/fresh.js`), so the email does not wait for the deploy. If that fails, it waits for its own deploy (`wait_for_deploy.sh`), never for a later one.
   Zyn on 2027-01-02, before this: seen to email 1 min 57 s, of which 79 s was waiting for deploys, another run's among them.
   A new bottle goes through the linker before the commit, and the pack refuses one that did not (`link-before-save.md`).
7. **Why was it missed?** `node scripts/why_missed.mjs <part of the address | store key>` in the API repo: mail, links, looks, gaps, hand-offs, refusals, data commits, and a one-line verdict. Kept in D1 for good.
8. **Quiet drops at Shopify shops** (`quiet.ts`, starts the fast lane): one request per shop every 10 min, "which 50 products changed last?", to Shopify's public Storefront API (`/api/<version>/graphql.json`, no key;
   tested on Craft Cellars 2027-01-02). `updatedAt` there is real and moves with every sale, restock and new page, so this covers every bottle of the shop, not a list. Owner's rule: ask one small question, read more
   only when the answer moved. A count or hash does not work: about 20 products change in 2 hours through ordinary sales.
   - Changed since the last check, for sale, a spirit, and not in stock in our data = `restock` / `new bottle` in `drop_log`, and a `drop_handoff` row. Published within a day but not for sale = `new page`, watched every
     minute for 6 h (Springbank 12's page appeared before its drop). Craft Cellars hides most sold-out bottles, so they are missing from the answer until they return.
   - What the store's scraper does not keep (glasses, liqueurs) is passed on once. Over 50 changes: asks again for 250; more = `quiet overflow`.
   - Replaced `hot.ts` and table `drop_hot` (100 pages looked at one by one, about 4,300 requests a day at Craft Cellars alone; migration 0005).

9. **Quiet drops at the other shops** (`hot_pages.yaml`, started by `quiet.ts` every 15 min; starts the fast lane).
   - The list is `lookup/hot.json`, recomputed at every deploy by `tools/lib/hot_pages.mjs`. No names anywhere (owner: nothing hardcoded, must follow the market).
   - Rule (2027-01-01): bottles above the staple tier, ranked by `q` in `rarity.json`, how reliably they sell out fast. It replaced a formula of its own after catching as many quick restocks
     (`docs/rarity-scoring.md`).
   - Own queue, own VPN key (`PROTONVPN_WG_CONF_WATCH`, CA#1116), `tools/check_hot_pages.mjs`. It saves nothing itself:
     restocks are "hot restock" lines in the run log, and `tools/hot_finds.mjs` starts one fast lane scan per shop with a new find. That scan uses the shop's own scraper, so a wrong find costs a scan, never a
     wrong alert. What was passed on is kept between runs in the Actions cache (`hot-finds-*`): at most 2 scans per find, an hour apart. WooCommerce shops answer for all their bottles in one request; others are read page by page, top 12.
   - It learns what "sold out" looks like per shop from a few pages known to be in and out of stock (`examples` in `hot.json`), so there is no per-shop code. "CANNOT TELL" = the pages look alike.
     Those shops are read by their own scraper in the same job (`tools/check_hot_scan.mjs`, also shows new bottles): with 10+ listed bottles (liquorama, legacyliquor) every run, the small ones in turn every
     6 hours (Co-op costs 140 requests a scan). Their pages are not read again for a day. No shop gets more than 15 requests an hour from the page checks (`PACE`), and one that refuses is left alone for an hour. A page whose own buy button says "Pre-order" is not in stock (KWM, two false restocks on 2027-01-01).
     Trial from the home IP 2027-01-01: reads sierrasprings, highlander, colordevino, crestwood, gull, strath, liberty, bcl, kegncork, thecrowncellars, silversprings, arc, fivevineswildwood; cannot tell for
     coop, rmwsb, devine and some Barnet shops with 1-3 listed bottles; KWM unsteady (it sells its rare bottles by ballot, so the owner does not mind).
   - Brand-new bottles at WooCommerce shops (added 2027-01-01): the same job asks each for its 50 newest products and logs `hot new` for a whisky, rum or gin in stock that our store file lacks. Covers
     Sierra Springs, Silver Springs, Color de Vino, Highlander, Crestwood, Liberty and Strath. Checked by hiding our data from it: 14 real bottles at Sierra Springs. Repeats every 15 min until a scan saves the bottle.
   - Finds at shops that need the VPN are scanned in the same job (`scripts/scan_here.sh`), straight after the shops that answer in one request (`--pass quick`); the others get a fast lane job without VPN.
   - **Barnet shops** (`tools/check_stock_counts.mjs`, same job): one request per shop, "how many spirits do you list?"; a number that went up starts a real scan, at most one per 30 min. The question is the scraper's own first
     request, found by running the scraper with a client that answers nothing. All 44 single-location shops answered on 2027-01-02, twice. Misses: a bottle arriving while another sells out between two looks. Logan's, Liquor Mart,
     LightHouse Bay, Borden's, Fox & Hounds and Drinks 4 Less keep sold-out bottles listed, so only new products show there. Not asked: Mid Island (5 shops), Neighbourhood (6), Angry Otter (50). Barnet has no "last changed"
     sort, no in-stock filter and no change time.
   - `hot.json` is made by the deploy and never committed.
   - Cannot see: brand-new pages at shops that are neither Shopify (`quiet.ts` sees those), WooCommerce, nor read by their own scraper.
   - Arrivals cluster in the same scan, not over the next days: when a sought-after bottle came back, another one had at the same store in the same scan 43% of the time (chance ~0%); within the next
     2 days 12%, no better than chance. So scan the whole store at once, which the fast lane does.

**Rollout, 2027-01-01 (all live; tracker `4c692358bb`, API `31895d5` + `e32a4fb`, migration 0003):**
- Direct store scan (Craft Cellars): 1.5 min, no changes. Second VPN key (Crown Cellars): tunnel up in ~20 s, 7 min in all (its "Other spirits" shelf alone is 4 min), 7 changes saved, site deployed, then
  2 of 2 alert emails sent. Save to alert: 52 s.
- Overlap proven on a real run: 53193059550 started before the Crown Cellars save and the owner's link commit `791a0b8c9d`, had its push rejected, and merged as `09ca7002fe`. All 18 changed listings and
  every link group checked: nothing lost. (Two of its links are not in the file because the owner's links already joined those bottles.)
- Worker hand-off: GitHub jobs started within ~3 s of the bottle being seen. The first live minute sent tequilas and a cognac, whose descriptions mention whisky barrels. A word list tried to fix that and let through moonshine and a Scotch *ale*, so it was removed on 2027-01-02:
  **nothing in the watcher looks at words.** `ours.ts` asks the shop which collections a product is in (7 products per request) and compares them with `shelves` in `lookup/store-<key>.json`, which the site build gets by running each scraper (`shelvesOf`). 18 of 26 Shopify stores are settled that way; 8 scrapers go through the whole shop (`shelves: null`), so there the job runs the scraper on the product. The job reports back what the scraper keeps (`tools/tell_watcher.mjs` -> `/drops/verdict`). A no holds until the product's title, type, tags, description or collections change; a job that failed is not a no.
- First live restock check, 23:50 UTC (4:50 pm owner time): green in 3 min 8 s, third VPN key up. All the shops that matter were read (Sierra Springs, Color de Vino, Highlander, Silver Springs, Crown Cellars, BSW;
  Liquorama and Legacy by their own scraper, 0 back or new). Logged 2 `hot restock` (both KWM, unsteady) and 6 `hot new`: 4 noise (2 Silver Springs club / dinner tickets, a Strath tasting package and a beer) and
  2 rums at Liberty (Zacapa XO, Matusalem 23), unconfirmed: see whether the next full scan saves them. 17 small shops with 1-5 listed bottles each were "CANNOT TELL" (Co-op and RMWSB among them).
- Worker, 2 h to 23:54 UTC: 119 of 119 runs ok, CPU median 12 ms, max 33; since it loaded the list (100 rows), median 14, max 24 over 16 runs. One `hot error`, the 404 from before the list was on the site.
- **Not proven:** the save of a single emailed bottle on GitHub (offline replay only). It needs a real drop.

Open, in this order:
1. **A real drop:** measure mail-to-alert (target 2-3 min), then delete `newsletter_trigger.ts` (it still starts a full small run per newsletter). The two "bottle in stock" runs of 2027-01-01 20:55 UTC were
   tequila and cognac, sent before the fix `e32a4fb` (21:00), so they measure nothing.
2. **Watch the first days of quiet finds** (live since 2027-01-02): false or repeated alerts, refusals, fast lane runs a day, Worker CPU (each shop with changes reads its store file). A `not ours` line in `drop_log` = rejected, with the collections it was in. New sold-out pages at the 8 whole-shop stores are watched every minute for 6 h, wine included.
3. **Linking by name in the fast lane** (medium): the same store code joins its group at once, other bottles wait for the next full run and have no rarity in the alert until then. Linker v2 and the classifier
   need the index, embeddings and a model download, so it takes either a light single-bottle path or that setup time.
4. **Full runs side by side** (medium): the merge is ready, but they share one queue and overwrite each other's Release files; needs one rebuild job for the latest commit.
5. **Liberty's "Spirits" shelf** (small): bottles filed only under the parent shelf (category 312), not under whisky, rum or gin, are never scraped. Found 2027-01-02: Zacapa XO and Matusalem 23, "Private Cellar December 2026".
   Keep only products in none of the three sub-shelves, and type them by name.
6. Multi-location Barnet shops, and the small shops the restock check cannot read. Push notifications. Send the email from the fast lane job itself (saves ~15 s).

## Next version: drop pipeline (design agreed 2026-12-29; the log-only watcher is live, the build is planned for Friday 2027-01-01)

**Why:** Craft Cellars' "Limited Springbank Release" (mailed 17:18 UTC). The trigger dispatched at 17:19:27, but the run waited 96 min in `tracker-cron`, then took 20 min.
Hazelburn 10 (live 17:17:57) was gone by the 17:29 scan. Springbank 12 CS went live at **18:21:46**, an hour after the mail (banner: "releases will be staggered"), and was gone by
~18:25. So one scan after the mail is not enough: the linked bottles must be WATCHED. Shopify's public `updated_at` gives no sell-out time: at this shop it is the time of the request.

**Owner's rules:** a normal-looking scrape commit (message says it came from an email), normal alert email, site updated, no separate "sighting" format; a fast full-store scan always
follows; no per-store or per-newsletter code; robust and self-healing. A fast alert with a quick code / name match is good enough; linking may follow. Same code = same product.

**Pipeline (one record, two places):**
1. Worker holds an IMAP IDLE connection, reads the mail, follows links, skips wine and bottles we already have in stock, checks stock, alerts through the normal rules.
2. It hands the same observations (url, code, name, price, time seen) to a small GitHub job outside `tracker-cron`: standard commit for those listings only, link, rebuild, deploy.
   A partial scan must never mark other listings removed. The commit keeps the seen price even if the bottle has sold out since.
3. Fast full-store scan behind it, then the scheduled runs.
- Each observation has a state (seen, alerted, committed) in D1; the minute cron retries whatever is unfinished, and the ledger stops a second alert.
- Overlapping runs: the email pack diffs a commit against its FIRST PARENT, so after a merge-on-push it sees the other run's changes and loses its own. Pass both shas explicitly.

**Measured 2026-12-29** (90 mails, 31 stores, Takeout of the label; test from the laptop, not the Worker):
- 31 links of one mail resolve in 0.54 s, 6 at a time. Free plan: 50 requests per invocation, 10 ms CPU.
- Links end at exact product pages for Mailchimp, Klaviyo and Constant Contact. Shopify Email tracks through the STORE'S OWN domain (`/_t/c/...`): keep following. Brevo (Crown Cellars)
  gave 12, 7 and 0 store links on repeat tries: retry. KWM links `/product/<id>` without the slug: match on the id. Never open unsubscribe, confirm or preference links.
- Drop test that needs no keywords: the mail links a SPIRIT that is not in our data, or not in stock, at that store. Words like "limited" and "rare" appear in ordinary sale mails.
- Stock check for the 53 newsletter stores: Shopify `.js` 24, schema.org tag 12, tag wrong on sold-out pages 3 (thecrowncellars, wowliquor, rmwsb), none 14: use the store's adapter for those 17.
- Linker v2 on two listings: under 20 s with cached vectors. "Springbank Hazelburn 10" did not link to "Hazelburn 10" (0.91 without the extra word). Separate linker R&D: borrow rarity at ~0.9 for alerts, rarity from the distillery.
- **Untested:** whether Shopify blocks the Worker's IPs, IDLE on the free plan, real end-to-end time. This laptop got HTTP 429 after a short burst.

**Added after the owner's review (2026-12-29):**
- KWM ballots never reach general sale: out of scope, never alert on them (owner).
- **Alert links:** emails link only to `#/item/<sku>`, never to the store. A bottle new to us shows "Item not found" there until the deploy, and Pages' CDN can serve the old files for up to
  10 min more (`max-age=600`). Proposed: the item page also asks the Worker for its fresh observations, and the email gets a direct store link.
- **Drop filter (proposed, to be tuned in log-only mode):** every newsletter gets ONE fast scan, so the filter only decides the follow-up. Watch a linked spirit that the store does not have in stock.
  Keep rescanning only when such a bottle, or a new arrival in that first scan, is rare or unknown everywhere. A returning staple (Fireball) does not count.
- **Follow-up pace:** linked bottles every minute (one small request each); full fast scans about every 15 min for 2 h, then hourly to 24 h, slower if a scan takes long or gets a 429.

### Rulings and state, 2026-12-29 (these win over anything above that differs)

- **Alert last.** Order = commit, build, deploy, alert, so that the bottle page is complete when the email arrives. The Worker does not alert first, the item page does not
  ask the Worker for data, and the email keeps linking only to our site. Estimated 2-3 min from live to alert (not measured). If that proves too slow, the answer is push notifications.
- **One Worker.** The watcher lives in the existing `spirit-tracker-api` worker on its own cron line (`*/1 * * * *`), so its CPU time and request limits are separate from the scrape
  clock's. It is the permanent first stage; only the log-only mode is temporary. It will replace `src/newsletter_trigger.ts`.
- **Built and deployed 2026-12-29, log-only:** API repo `src/drops/`, `migrations/0002_drops.sql`, `scripts/check_drops.mjs` (offline test), `scripts/drop_report.mjs` (prints the log). Tracker repo
  `tools/lib/store_links.mjs`, called by `build_public_api.mjs`: `lookup/store-<id>.json`, 116 files, 6.2 MB in total, largest 0.5 MB, on the site only, never in git.
- **Live check, 21:11-21:17 UTC:** the timer fires every minute, holds the 50 s Gmail connection, and Shopify answered all 7 looks at Springbank 12 with 200. First run started ~11 min after
  the deploy. **CPU 8-17 ms a run with no mail to read, over the free plan's 10 ms;** none was killed so far. The second Shopify request per look (`.json`) was then removed.
- **After that change (31 runs, 21:29-21:59 UTC):** mean 6.7 ms, highest 12, two over 10, all `ok`. The store files went live at 21:58 UTC. No mail had been read yet.
- **Second VPN key:** GitHub secret `PROTONVPN_WG_CONF_FAST` (Vancouver, CA#927) saved 2026-12-29. Nothing uses it and its connection is untested.
- **Why the fast lane must skip the rebuild as well as the queue:** Strath's newsletter run 52613475077 was started 21:04:28 UTC, waited 26 min, then ran 27.5 min, of which the scrape was 3.
- **First real newsletter (Franco's, 16 links, no products, 22:13:05 UTC):** read 21 s after it arrived; the runs around it used up to 36 ms CPU and Cloudflare let them finish. It took 6 min to
  close, because an Instagram link behind a tracking address answered 429 and was retried. Fixed in `src/drops/links.ts`: social links are now also skipped after a redirect.
- **Open:** CPU with more real mails; whether shops refuse a longer list; how long drops last. A mail whose store file is still 404 is closed with an error and its links are never followed.
- **Drop filter:** rarity alone misses EH Taylor Small Batch (0.39; rare starts at 0.60). Decide from the log. KWM ballots never reach general sale: out of scope.
- Later: push notifications, and rarity / allocated-drop filters in the notification settings.

### Build session, Friday 2027-01-01 (start here)

The owner wants to build on Friday, after the weekly usage reset, on data the watcher collects by itself until then.

**Read first (about 10 minutes):**
1. `cd ~/spirit-tracker-api && node scripts/drop_report.mjs 4`: every newsletter, its new or back-in-stock bottles, and each stock change on the pages it watched.
2. CPU of the `*/1 * * * *` runs that read a mail (Worker logs, `cloudflare-personal` connector, read only). Cloudflare's free plan keeps logs about 3 days, so Tuesday's are gone by then.

**What the data must answer:**

| Question | Where | What it decides |
|---|---|---|
| Is every newsletter read, for the right store, without errors? | `drop_mail` against the Gmail label | whether the watcher can start real work |
| Does a run with mail finish? | Worker logs: any outcome other than `ok` | reading and checking in one run, or in two |
| How long from the mail's arrival to its first bottle check? | `drop_mail.received_at`, `seen_at`, first `drop_look` | what is left of the 2-3 min |
| How long do linked bottles stay in stock? | `drop_look` changes | whether alert-last is fast enough |
| Do shops refuse us at one look a minute? | `drop_look` status other than 200 | the pace |
| Which mails were real drops? | read them by eye | the drop filter |

Few drops in three days is likely. The filter can stay loose at first, because a wrong guess costs one small job; the steps below do not depend on it.

**Build order:**
1. Test `PROTONVPN_WG_CONF_FAST` from GitHub against the newsletter stores that need the VPN.
2. Design, then build, the small job: standard commit on `data` for the mail's bottles only, links, their part of the site, alert last. Settle first: retry when a full run pushes first; a full run
   that started earlier must not undo the new rows; no second alert from the next full run (the email pack compares a commit with its first parent, so pass both commits explicitly);
   Release assets both jobs write; the site deploy. Time every stage against 2-3 min.
3. Fast full-store scan behind it.
4. Only then stop newsletters starting full runs, and remove `src/newsletter_trigger.ts`.
5. Drop detection without an email: workshop and experiment first, see "Detecting drops without an email" below. The replay of past arrivals needs nothing from steps 1-4 and can be done first.
6. Runs side by side and a faster rebuild for every run, see the next section. Its merge rules are the same ones step 2 has to settle, so design them once, for all runs.

### Daily check, 2026-12-30 (covers Dec 29 22:45 to Dec 31 00:47 UTC)

Seven newsletters, all read for the right store with no error; a normal scrape was triggered at the same minute as each. No linked page changed stock while it was watched, so there is still no measured drop.

| Mail (UTC) | Store | Read after | First bottle check after | Links | CPU | What it held |
|---|---|---|---|---|---|---|
| 15:45:37 | bsw | 20 s | 22 s | 29 | 54 ms | 5 known bottles in stock; 2 Penelopes new to us, both sold out at the first check; tequila, cognac |
| 16:10:03 | thecrowncellars | 24 s | 25 s | 13 | 24 ms | 9 known in stock; 3 others, all 403 |
| 16:31:59 | wineandbeyond | 27 s | none | 9 | 28 ms | no product links |
| 16:45:51 | highlander | 6 s | none | 5 | 23 ms | no product links |
| 16:50:25 | thecrowncellars | 32 s | 33 s | 13 | 40 ms | 5 known in stock; Eagle Rare 10 and Jack Daniel's Barrel Strength Rye, sold out in our data; 5 others; all 7 checks 403 |
| 17:16:21 | bcl | 8 s | 67 s | 66 | 34 ms | no whisky, rum or gin: wine, tequila, cognac, liqueur |
| 19:04:02 | canadianliquor | 25 s | 26 s | 27 | 39 ms | 5 wines; Laphroaig 10, known in stock |

- **Worker runs:** 1,546 logged, all `ok`. CPU mean 7 ms, median 5, 99th percentile 22, max 54 (the bsw mail).
- **Crown Cellars refuses the Worker:** 403 on all 10 pages it tried. The Worker cannot check bottles there, so step 2 needs a VPN job for such stores. Expect the same at the other stores that block data centres.
- **A linked bottle is not always a drop:** our scans had Eagle Rare as sold out since Dec 30 01:48 and the Jack Daniel's since Dec 29 22:40, and the 22:55 scan on Dec 30 still did. Whether either came back briefly
  is unknown. The two Penelopes were sold out 22 s after the mail; whether they had ever been on sale is unknown too.
- **Two of seven mails had no product links,** so only the full-store scan can cover those.
- **Off-category pages:** nearly every page watched for 6 h was wine, tequila or cognac. Filter on the page's type before watching.
- **Pace:** bsw (7 pages), bcl (7) and canadianliquor (5) were checked every minute without a refusal.
- **Scrapes:** the one red run was the Borderline alarm, fixed the same day (`run-failures-2026-12-30.md`). The current VPN address got 429 from Shopify stores in several runs, so test the second key early on Friday.

**Lost alert email, 2026-12-31 08:48 UTC (run 52928954855).** The scrape saved its data and the site deployed, but GitHub answered HTTP 500 when the run
tried to start "Send email pack", and nothing retried. The pack compares one commit with its parent, so later runs do not make up for it: commit
`bfd2ac0f52` got no alerts. (Sent by hand 19:16 UTC: 2 emails.) The fast lane (and `cron_tracker.yaml`) must retry that dispatch, and notice a data commit that never got its email.

**First measured drop: Craft Cellars, 2026-12-31 (times UTC, from `drop_mail` / `drop_look`, one look a minute).** Mail received 16:44:00, read
16:44:27, first look 16:44:28. The shop called it "3 limited releases", one per household:

| Bottle | Went on sale | Sold out (first seen) | On sale for |
|---|---|---|---|
| Cadenhead Laphroaig 10, $124.99 | 16:44:19 | still in stock 19:16 | 2.5 h + |
| Weller Antique 107, $129.99 | 16:53:55 | 17:26 | ~32 min |
| Cadenhead Enigma Speyside 17, $239.99 | 16:53:58 | 17:28 | ~34 min |

- The mail came BEFORE two of the three were on sale: their pages were 404 for about 10 minutes after it. Keep re-checking a linked 404 page; one look at
  mail time would have missed both. The mail's Hazelburn 10 link was 404 throughout (to 19:16).
- The newsletter-triggered scrape (run 53002047101) committed at 17:12:30 with all three in stock; its email job finished 17:13:56, about 20 minutes after
  Weller and Enigma went live and 12-14 minutes before they sold out. The watcher had seen both live at 16:54:26, 28 seconds after they went on sale.
- That job sent three emails: all had Enigma, one also had the Laphroaig, Balmenach and Glen Spey. Weller was in the pack (as `776239`, a return to
  stock) but matched nobody's rule: nine other stores already had it.

### Answers from the week's data, 2027-01-01 (Dec 29 22:13 to Jan 1 19:00 UTC)

| Question | Answer |
|---|---|
| Is every newsletter read, for the right store, without errors? | 20 mails from 11 stores, all filed under the right store, read 4-32 s after arrival. Two closed with an error: Franco's (Instagram link, fixed) and Baseline, Jan 1 16:01: `TypeError: Invalid URL string`. That was one malformed link; the other links were still followed, but the mail was retried until it gave up. Fixed in `links.ts`. Not compared with the Gmail label. |
| Does a run with mail finish? | Yes. Dec 31 00:45 to Jan 1 19:00: 2,484 runs logged (about 2,539 minutes), all `ok`. CPU mean 5.8 ms, median 4, 99th percentile 19, max 46; 371 over the 10 ms limit, none killed. |
| Mail to first bottle check? | Typically 20-35 s. |
| How long do linked bottles stay in stock? | One real drop, two sell-outs: ~32 and ~34 min. Springbank 12 on Dec 29 lasted ~3 min at most by inference (published 18:21:46, owner saw it gone ~18:25); **no scan ever saw it in stock**. A 2-3 min alert suits the first kind and only just the second. |
| Do shops refuse one look a minute? | Shopify shops and BCL: no refusal. Crown Cellars: 403 on all 10 pages, so it needs the VPN. |
| Which mails were real drops? | 1 of 20 (Craft Cellars, Dec 31). The rest were sales, wine or tequila. |

- **Emails cover only part of it.** Since Dec 29 22:13 the price history shows 58 arrivals that are rare (0.60+) or carry an allocated name; 48 were at stores we get newsletters from, but only
  Craft Cellars' five are known to have been linked in a mail. Crown Cellars' two mails had 8 links we could not open or match, so that count is a minimum. BSW's four Octomore / Laddie 10 listings
  arrived two hours after a BSW mail that linked only wine.
- **Timed scans are too sparse for short drops:** the middle gap between two scans before such an arrival was 3.7 h (a quarter were 12 h or more). A 30-minute drop is mostly missed.
- **Drops seen to go within 3 h since Dec 24:** Craft Cellars Dec 29 (mail), Craft Cellars Dec 31 (mail), Silver Springs Dec 29 (no mail). Crown Cellars' Tamnavulin and Fujis also went in one 2.1 h gap; not checked
  whether that was a real sell-out. Times are scan times, so drops that came and went between scans are not in this list.
- **Stores do follow each other:** Cadenhead Balmenach 15 and Glen Spey 16 were at Crown Cellars on Dec 30 21:09 and at Craft Cellars on Dec 31 17:12, 20 h later. One case, not proof.
- **The queue is still the biggest delay:** the run dispatched Jan 1 17:04 finished 18:09, 65 min later.
- Script: scratch `week/replay.js` (41 s), a starting point for the quiet-drop experiment.

**Newly failing stores (not part of the pipeline):** Co-op World of Whisky moved, Every Wine & Spirits is down: `docs/handoffs/coop-everywine-failures-2027-01-01.md` (another agent).

**The benchmark (owner, 2027-01-01): Springbank 12 CS, Craft Cellars, 2026-12-29.** The next one must end up as a commit on `data`. If we ever miss one, the log must PROVE why, so that it can be fixed.
- Its page WAS linked in the 17:18 mail (checked by following the mail's links), 63 min before it went live and ~3 min before it was gone. The watcher re-checks a dead link every minute for 6 h, so it should
  have seen it. `scripts/check_drops.mjs` in the API repo replays this case.
- Proof needed for every drop: mail arrived, mail read, each link and where it led, every gap in the watching, each stock change, hand-off to GitHub, commit, deploy, email. Worker logs last 3 days, so keep this in D1.
- Commit the sighting FIRST, with the price and time seen, even when the bottle is already gone. Linking and the store scan come after.

**Which stores matter most (owner, 2027-01-01):** general code for all, tuned for stores that really sell rare bottles: Sierra Springs, Craft Cellars, Liquorama, Color de Vino, Silver Springs, Whisky Drop, probably Crown Cellars.
Rank by history (`docs/small-scrape-candidates.md`: Craft Cellars, 23 of 41 sold-out allocated bottles gone within 13 h; Sierra Springs 14 of 66; then Liquorama, BSW, Whisky Drop, ZYN), not by a fixed list. KWM and Strath: 5-10 min is fine.

**Trimmed build order (owner agreed 2027-01-01, usage is tight; each step is useful alone):**
1. Small fixes: one bad link must not end a mail; retry a failed email dispatch.
2. Small GitHub job for the mail's bottles, outside the queue, started by the Worker when a linked spirit is in stock and new to that store: commit, link, deploy, alert. Keep re-checking linked 404 pages.
3. Fast full scan of that one store behind it, then stop newsletters starting full runs.
4. Quiet drops: a cheap "what is new" check, log-only first, on the Shopify stores (new listings by `published_at`; a restock will not show), then look for the Barnet equivalent.
5. Later: runs side by side and a faster rebuild for every run, VPN for Crown Cellars, learned timing, push.

### Runs side by side, and faster runs in general (owner, 2026-12-30)

**Owner's request:** runs must be able to run at the same time, so that no backlog builds up. A speed-up with no downside goes into ALL scrapes, not only the fast lane. A speed-up with a
downside is fine for the fast lane alone.

**The backlog, morning of 2026-12-30:** seven runs were started between 16:32 and 17:43 UTC and ran one after another until 18:21. Started to finished:

| Run | Started (UTC) | Waited | Ran |
|---|---|---|---|
| 52792540721 | 16:32 | 0 min | 24 min |
| 52795050440 | 16:46 | 10 min | 21 min |
| 52795402466 | 16:48 | 29 min | 25 min |
| 52795943346 | 16:51 | 52 min | 7 min |
| 52796859255 | 16:56 | 54 min | 2 min |
| 52800488651 | 17:16 | 37 min | 4 min |
| 52805168393 | 17:43 | 14 min | 25 min |

Three short runs (2 to 7 min) waited 37 to 54 min each. Those are the ones that gain most from running side by side.

**What overlapping runs share, each needs a rule:**
- **`data/db/*.json`:** one file per store and category, so runs on different stores do not touch the same file. The same store in two runs does: the newer scan must win, and an older one must not undo it.
- **Files every run writes:** `sku_links.json`, `sku_links_auto.json`, `db_last_scraped.json`. Re-apply this run's additions on top of the latest version instead of overwriting the file.
- **Release assets (index, recent, rarity, stats, embeddings, skus):** the last upload wins, even when it was built from older data. Idea to test: runs only scrape, link and commit, and ONE rebuild job
  makes the assets from the latest commit; commits that land during a rebuild share the next one.
- **Alert emails:** the email pack compares a commit with its first parent. Pass both commits explicitly, so each run reports its own changes exactly once.
- **Push:** when another run pushed first, fetch, re-apply, push again.
- **VPN:** one job per key. Two keys now allow two VPN jobs, once the second is tested.
- **Shops:** never two runs on the same store at once, and all Shopify shops count as one limit per address.

**Speed for every run:** the scrape is the small part (3 of Strath's 27.5 min on 2026-12-29). Time each stage of a big and a small run first, then take the largest. Known large ones: `build_viz_index` (7 to 10 min),
two later builds (about 2 and 5 min), linker v2 (3 to 4 min until the launch listings pass 25 days). Rebuilding only what changed is the first idea; its output must equal a full rebuild on the same data before it ships.

**Order:** time the stages, agree the rules above, speed up the rebuild, then remove the single queue last. Test overlap on a copy of the data branch first: same store twice, two stores, a push race, a run that dies halfway.

## As built (owner's scope, 2026-12-23): a newsletter email starts a normal scrape of that store

- Code: `src/newsletter_trigger.ts` in `~/spirit-tracker-api`. Every minute the Worker cron opens **only the Gmail label `newsletters`** in
  brennan@codexwilkes.com over IMAP (the `MAIL_USERNAME` / `MAIL_PASSWORD` it already sends with; that login is known to work), looks for new
  mail to `spirit+<storeKey>@codexwilkes.com`, and starts `cron_tracker.yaml` with `mode=small vpn=true stores=<keys>`.
- **Never open the inbox or All Mail:** it is the owner's personal mailbox (owner, 2026-12-23).
- Unknown store keys are ignored, and so are repeats for a store within 15 minutes. Its place in the mailbox is one KV key, `newsletter/label-state`.
- **Before it works:** (1) `spirit@codexwilkes.com` must exist as an alias of brennan@ (requested 2026-12-23, up to 24 h); (2) a Gmail filter,
  To `spirit@codexwilkes.com`, applies the label `newsletters`; (3) push the API repo. Sign up to newsletters only after a test mail starts a run.
- Speed: one store saves little. A four-store run on 2026-12-23 took 21 min, about 18 of them after the scrape (site index ~7 min,
  two later builds ~2 and ~5 min). Speeding up those builds, or the fast lane below, is the way to faster alerts.

## Done 2026-12-23: stop runs cancelling each other

All tracker runs share one queue (`tracker-cron`). By default GitHub keeps only **one** waiting run, and a newer one cancels it. **This has already happened:** on 2026-12-22 a run started by
hand at 07:30 UTC waited behind the big run, and was cancelled at 08:06 when the automatic retry joined the queue (run 51000857263, which never started a job).

Since May 2026, GitHub can keep up to 100 runs waiting, roughly in order. Now in `.github/workflows/cron_tracker.yaml`:

```yaml
concurrency:
  group: tracker-cron
  cancel-in-progress: false
  queue: max
```

## The idea

Sign up to each store's newsletter with its own address. When an email arrives, the address says which store sent it, and a scrape of that store starts. The aim is to catch rare drops that
sell out in minutes. Going by the recipient still holds up: newsletters come from shared senders such as Klaviyo, so the sender is unreliable.

## Step 1: a two-week trial with no code

The question to answer first is whether newsletters announce real drops before the bottles are gone.

- **Address:** `codexwilkes.com` mail is already on Google, and Google delivers `name+anything@` to `name@`. So `spirit+bsw@codexwilkes.com` should work with no setup, as long as a `spirit@` mailbox or alias exists
  (not checked). Send one test email first. Some signup forms refuse a `+`.
- **Stores and signup pages** (checked 2026-12-23, forms seen but not submitted). All are on the small run:

  | Store | Address to use | Where to sign up |
  |---|---|---|
  | Craft Cellars | `spirit+craftcellars@codexwilkes.com` | Footer of https://craftcellars.ca/ |
  | ZYN | `spirit+zyn@codexwilkes.com` | https://zyn.ca/pages/email-list-sign-up-form (tick every spirits price range) |
  | BSW | `spirit+bsw@codexwilkes.com` | Footer of https://www.bswliquor.com/. Its popup promises "limited releases" |
  | Canadian Liquor | `spirit+canadianliquor@codexwilkes.com` | Footer of https://www.canadianliquorstore.ca/ |
  | Highlander | `spirit+highlander@codexwilkes.com` | https://highlanderwine.com/newsletter-signup/ |

  All stores: `docs/newsletter-signups.md` (2026-12-24). The owner signed up for all of them 2026-12-24, and a Sierra Springs run started that afternoon. Spares: Whisky Drop and Malts & Grains
  both have one in the footer.
- **Filter:** a Gmail label for `to:spirit+`, so arrival times are easy to read later.
- **After two weeks:** compare each email's time with our stock history. Did the bottle appear in our data before or after the email, and how long did it last?

**Go on only if** at least one drop was announced by email, missed by our schedule, and still in stock a few minutes later.

## Step 2: if the trial works, build a fast lane

A normal run is too slow. A small run on 2026-12-23 took 23 minutes: about 1 minute to check out the repo, half a minute for the VPN, and 21 to scrape, rebuild and save. Alerts go out at the
end.

| | How it works | Trade-off |
|---|---|---|
| A. Reuse the normal run | Start `cron_tracker.yaml` for one store | About a day of work, but alerts arrive 15+ minutes later |
| **B. Fast lane (suggested)** | A separate workflow scrapes one store, compares it with the last saved data and emails new listings straight away. It commits nothing, and the next normal run records them | Perhaps 2 to 4 minutes (estimate). Needs a way to stop the next run alerting twice, and new listings won't be linked yet |

**How the email starts the run:**

- **`lists.codexwilkes.com` on Cloudflare is effectively out.** The domain's DNS is at Namecheap and the owner has ruled out moving it. Cloudflare only lets a subdomain be its own zone on
  the Enterprise plan, and its Email Routing works per zone.
- **Option 1:** a separate cheap domain whose DNS is on Cloudflare. Email Routing then hands each message straight to the API Worker. This is the cleanest.
- **Option 2:** a small Google Apps Script that checks the Gmail label every minute and calls the Worker. No new domain, but slower and one more thing to maintain.

## What the July plan gets wrong now

| July plan | Now |
|---|---|
| A GitHub token must be added | Done. `GH_DISPATCH_TOKEN` exists, and `src/tracker_schedule.ts` already starts runs |
| VPN is disabled | It works. Some stores fail without it, so pass `vpn=true` for anything in `VPN_FIRST_STORES` (`cron_tracker.yaml`) |
| 35 store keys, listed in the plan | Over 110. Generate the list, don't copy it |
| Dispatch with `mode=big` | Use `mode=small` with `stores=<key>`. Big mode also rebuilds and commits the large reports |
| Extra runs queue up safely | They do once the fix at the top is live |

If building: accept known store keys only, and ignore repeats for the same store for 15 to 30 minutes.

## Questions for the owner

- Will you sign up for the five newsletters in step 1?
- Only if step 2 happens: is a fast alert without linking or rarity information acceptable?

## Sources

- GitHub queue setting: https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency and
  https://github.blog/changelog/2026-05-07-github-actions-concurrency-groups-now-allow-larger-queues
- Cloudflare subdomain zones: https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/ and https://developers.cloudflare.com/email-routing/setup/subdomains/

## Quiet drops: no newsletter at all (Silver Springs, 2026-12-29)

- Springbank 10 / 15 appeared with no email. Scanned 22:02:38Z (by luck, in a big run's VPN retry), saved 22:40, alert job done 22:42: 40 min from scan to alert. The previous clean scan was 08:34Z.
- Stock data is not proof the public can buy: at 22:52Z the API said 6 of the 15 in stock and purchasable, but it is in category `whisky-club-exclusives` (43 members, full, wait list) and its page redirects visitors to the homepage. The 10 (4 left, limit 1) and Longrow were public. Unknown whether the 15 was public at 22:02Z and moved later. Owner (2026-12-29): club-only bottles may show up and alert; no filter and no page check wanted.
- `silversprings` was missing from the live `STORES_SMALL_DEFAULT`; the line adding it (with kegncork, lime, vinearts, bcl) was still uncommitted.
- Signed up (`docs/newsletter-signups.md`), but no mail from them in the export or in `drop_mail`.

### Detecting drops without an email (owner wants this in the plan)

**Status: NOT designed. Friday starts with workshopping, experiments and Q/A with the owner, before any build.**

Owner's requirements (2026-12-29): dynamic and generic enough for all, or at least most, stores; efficient and clever; explicitly NOT "search for Springbank every 5 minutes". No hand-kept bottle or store lists.

Ideas to test against each other (none tried):
- **Cheap "did anything change" signal per platform**, full read only when it moves: item counts, in-stock counts, ETag / Last-Modified, sitemap dates, newest product id. Belongs in the platform modules, so one build covers all of that platform's stores (Barnet first: 45).
- **Adaptive pace:** a fixed request budget, spent where a rare arrival is most likely now, learned from each store's own history (day, hour, time since last drop) and from what it just did.
- **Cross-store signal:** a rare bottle landing at one store raises the pace at others that have carried it (same distributor shipment). Check in the history whether arrivals really cluster.
- **Unlisted pages:** product pages that exist before they go on sale (Springbank 12's was created 7 weeks earlier) as an early warning.

Owner's reactions (2026-12-29), which set the order:
1. **Unlisted pages: "critical", definitely workshop and experiment.** Per platform: can we see a page before it is on sale, and does something flip at the drop (published, stock, price, category)?
2. **Cheap change signals: "great idea"**, maybe run by the Worker and triggering the same fast scrape as a newsletter. Must not get us rate limited: stores on one platform can share one limit (all Shopify shops share a 429 block per address), so budget requests per host address, not per store; back off on the first 403 / 429; keep these checks from using up the allowance the real scrapes need.
3. **Cross-store signal:** owner sees Springbank drops cluster. On 2026-12-29: KWM (ballot), Craft Cellars (missed), Silver Springs (caught; a Springbank 10 was bought from the alert). The owner said Lime for the third, but our data has no Springbank arrival there; confirm.
4. **Learned timing:** maybe, looks harder. Later, on top of 2.

Experiment: replay the price history to score each idea on rare arrivals caught, minutes of delay, and requests per day; then a log-only trial on a few stores per platform. Scrape times limit how finely the replay can see.

A third trigger besides timed scrapes and newsletters, feeding the same fast save + alert job. First thoughts, as building blocks only:

1. **Rare-bottle check:** ask the store only about names worth catching (rare tier, shortlisted, Springbank-type allocated names) and compare with the last known stock. Silver Springs answers `products?search=springbank` in one request.
2. **Shelf check:** re-read just the whisky shelf. Silver Springs Scotch is 3 requests, ~7 s through the VPN, against a 40 min full pass.
3. **New-arrivals check (Shopify, 21 stores):** newest published first. Springbank 12's `published_at` was its drop time. Untested; a restock of an already published page would not show.
- **"Last modified first" is no good alone:** the sort works on the Woo Store API (0.5 s), but Silver Springs' stock sync touched 100+ products within 2.5 min, so a restock drowns.
- Adapters by platform: Barnet 45, Shopify 21, Woo Store API 9, gulp 7, Wix 6. Barnet covers the most stores; its cheap query is still to be found.
- Pace by history: every few minutes at stores with past allocated drops, in opening hours; slower elsewhere; back off on 403 / 429. Learn each store's usual drop days and times from the price history.
- Open: who polls. The Worker is on time but has 50 requests a run and a datacenter address (Imunify360 at Silver Springs refuses GitHub's direct one, the Worker's is untested); a GitHub job has the VPN but takes a minute or two to start.
- Test first: replay past rare-bottle arrivals from the history to pick the stores and names.
