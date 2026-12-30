# CI / automation and run observability

> Moved verbatim from the root `CLAUDE.md` on 2026-10-14 to keep that file small. CLAUDE.md keeps a condensed summary and a pointer here. Section cross-references (§"…") refer to the old CLAUDE.md layout; most of those sections now live in docs/ files named in CLAUDE.md.

## CI / Automation

`.github/workflows/cron_tracker.yaml` is **dispatch-only**. Its clock is a Cloudflare Worker cron
in `~/spirit-tracker-api` (`src/tracker_schedule.ts`, `wrangler.toml` `crons = ["25,48 * * * *"]`),
which matches on Pacific wall time (DST-proof) and POSTs one `workflow_dispatch` per slot using
the Worker secret `GH_DISPATCH_TOKEN` (fine-grained PAT, Actions r/w on this repo). No KV, no retries.
- **Big** (all stores, direct): dispatched 23:25 / 11:25 PT (run ~30 min → email ~00:00 / 12:00 PT)
- **Small** (sierra_springs, craft_cellars, colordevino, liquorama, zyn, highlander, whiskydrop, maltsandgrains, canadianliquor, bsw, thecrowncellars, liquorano, wowliquor, alwaysliquor, mixtale, beaconlanding, baseline, liquorexoutlet, silversprings, lime, vinearts; VPN): dispatched
  :48 before 03/06/09/15/18/21 PT (run ~10 min → email ~on the hour). 02:48 does not exist on the
  spring-forward day, so that one run is skipped once a year.

**Why not GitHub `schedule:`** (measured 2026-09-14..10-05): scheduled triggers started 2-5 h late
(median 4.8 h for the 05:45Z big, 2.9 h for 17:45Z), varied by up to 3 h day to day, and 54 of 176
(31%) never fired at all. Dispatched runs start with 0 s delay.

**One-shot failed-store retry.** Store failures are usually a bad random Azure egress
IP (see §"Datacenter-IP Blocking"), and recover on the next run's different IP. So after
a run, if the tracker's `[[FAILED-STORES]]` sentinel is non-empty, `run_daily.sh` surfaces
those store keys as the `failed_stores` step output, and the workflow **re-dispatches
itself** for exactly those stores (`-f stores=… -f mode=big -f is_retry=true -f vpn=<opposite>`) on a fresh
runner with the other egress (direct ↔ VPN). `is_retry=true` makes the retry skip its own retry step (no recursion — exactly
one retry), and `concurrency: tracker-cron` queues it until the first run fully completes (`queue: max` since
2026-12-23; before that a newer run cancelled the waiting one, e.g. run 51000857263).

**Stores a run hands over without trying (2026-12-29).** A scheduled direct big run skips `VPN_FIRST_STORES`; a scheduled VPN small run skips
`DIRECT_FIRST_STORES` (zyn, whiskydrop, canadianliquor, lime, vinearts: Shopify answered 429 to the VPN address on all of them, and the
waits kept that run scraping ~20 min longer). The retry run carries them, so one follows every scheduled run. Runs with a `stores` override skip nothing.

Each run executes `scripts/run_daily.sh`, which:
1. Sets up / repairs the `.worktrees/data/` worktree
2. Pulls latest `data` branch and merges `main` into it
3. Runs the tracker (writes `data/db/` JSON + a `reports/*.txt` file)
4. Builds viz artifacts via `tools/build_*.js` scripts
5. **Re-encodes the linker embeddings** (`build_dataset.mjs` → `tools/linker_ml/encode.py`) with the
   fixed fine-tuned checkpoint so newly-scraped SKUs get vectors — weights are NOT retrained here.
   See `tools/linker_ml/CLAUDE.md` §"Shipping the checkpoint" (best-effort; skips if no venv/checkpoint).
6. **Auto-link classification** (`tools/auto_link_classify.mjs --since 25`) — appends high-confidence
   cross-store links to `data/sku_links.json` using the just-written embeddings.
   See §"Auto-Link Classification + Review". Best-effort; before the email pack so alerts reflect
   the new groupings.
7. Commits + pushes all changes to the `data` branch
8. Triggers the Pages deploy and email pack workflows

## Run Observability (commit messages)

Every `data`-branch commit from `run_daily.sh` encodes run health so failures are
visible at a glance in `git log` over time:

- **First line**: `run: <ts>` — and, when any category's scan threw, ` | FAILED(n): Store | Label; …`.
  Source of truth: the tracker prints a stable `[[FAILED-CATEGORIES]] …` sentinel on
  stdout (always, even on no-op runs); `run_daily.sh` tees tracker output and lifts it.
  Internally, `report.failedCategories[]` (`{ store, key, label, reason }`, populated in
  `run_all.js`'s catch) also renders a `FAILED CATEGORIES (n)` section in the report body,
  one `✗ Store | Label: reason` line each.
- **Body**: a `runner: ip=<egress-ip> run_id=… os=… name=…` line (egress IP via
  best-effort `api.ipify.org`) so store blocks can be correlated to the runner IP —
  most store failures are datacenter-IP reputation (see §"Cloudflare Egress Proxy").
- **Failure reasons (body, 2026-10-21)**: one `failed: <Store> | <Label>: <reason>` line per failed
  category, after the `vpn:` lines and before the report; absent when nothing failed. The tracker
  prints one `[[FAILED-REASON]] <Store> | <Label>: <reason>` sentinel per failure (next to
  `[[FAILED-CATEGORIES]]` / `[[FAILED-STORES]]`, which are unchanged) and `run_daily.sh` rewrites
  each to `failed: …`. Retry runs write them too (each run's commit lists its own failures).
  `reason` = the thrown message (`e.message`, or the string/`String(e)` if not an Error), plus
  `(<cause.code>)` when the error has a cause (undici's `fetch failed` is otherwise unspecific),
  whitespace collapsed to one line, capped at 200 chars with a trailing `...`. A thrown value with
  no text at all prints `(no message)`; nothing else is defaulted.
  Review: `git log origin/data --format=%B | grep '^failed:' | sort | uniq -c | sort -rn`. Reasons
  that embed counts or ids split into separate buckets; collapse them with
  `sed -E 's/[0-9]+/N/g'` before `sort`. Only runs that produced a commit are recorded, and the
  history starts at the first run after this change.
- **Stuck categories (2026-12-23)**: the mass-removal guard keeps the old listings live, counts as a success and gets no retry, so a
  broken store could stay guarded for weeks (Silver Springs, December). A guarded scan now stamps `guardedSince` into the category's DB
  file; the next clean scan drops it (`db.js::buildDbObject`). At 20+ hours (`src/main.js` `GUARD_STUCK_MS` = three big runs in a row)
  the tracker lists it in `[[STUCK-CATEGORIES]]`, `run_daily.sh` adds ` | STUCK(n): …` to the first line, and the workflow's LAST step
  fails so GitHub notifies the owner. **A red tracker run whose only failed step is that alarm has shipped everything.** It fires once per
  breakage (`guardAlarmedAt` in the DB file, `[[ALARM-CATEGORIES]]`; owner wants no repeat emails); `STUCK(n)` stays in every subject. Hours, not a run count, because small, retry and hand-dispatched runs scan
  close together. Replayed over 594 runs from 2026-10-09: fires for Silver Springs and Horseman only.
- **Limitation**: the `meaningful`-changes short-circuit means a run where *everything*
  fails (no data at all) writes no commit, so it leaves no record. Partial failures
  (the common case) do commit and are recorded.
