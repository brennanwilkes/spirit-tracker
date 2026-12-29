# Email-triggered scrapes

Written 2026-12-22, researched further 2026-12-23. **Status: built and deployed 2026-12-23, waiting on the mail alias and a Gmail filter (see "As built"). Everything from "The idea" down is
background from before the build; where they differ, "As built" wins.** The
base plan is `~/spirit-tracker-api/EMAIL_TRIGGER_PLAN.md` (July 2026, not committed). This file says what has changed since.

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
