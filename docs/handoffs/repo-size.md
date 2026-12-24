# Repo size: most of the growth is avoidable

Written 2026-12-22, checked against the code 2026-12-23. **Status: steps 1 to 3 are built (1 and 2 on 2026-12-23, plus `db_commits.json`). The live runs passed on 2026-12-23. Left: the two-week re-measurement (about 2027-01-06).** Background:
`docs/data-branch-growth-mitigation.md`.

## Where we are

GitHub reports **about 820 MiB** (823 on 12-22, 817 on 12-23), up from 682 on 2026-10-10: roughly 58 MiB a month, where the docs say 37. At that rate the 1 GB
recommendation arrives around **April 2027**, not July. The December launch roughly tripled the store count, so it could come sooner. 1 GB is a
recommendation, not a block. The real cost today is CI clone time (56 to 79 s per run).

## Built 2026-12-23, and what this doc had wrong

Every push is self-contained (`--no-thin`), so it uploads a full compressed copy of each touched file. GitHub repacks later, so the lasting cost lies between
the two columns. The 32 runs from 12-21 to 12-23 (repacked figures cover a slightly longer window):

| Path | Uploaded | Fully repacked | Now |
|---|--:|--:|---|
| `data/db` | 33.7 MiB | 0.4 MiB | 11.3 MiB uploaded: only files with a real change |
| `db_commits.json` | 22.5 MiB | 0.1 MiB | Not committed; rebuilt each run, before `build_viz_index.js` |
| `reports/` (nearly all `common_listings`) | 18.1 MiB | 1.2 MiB | Retired (step 3) |
| `sku_links.json` | 7.1 MiB | under 0.1 MiB | Left as is |
| `rarity.json` | 1.9 MiB | 0.7 MiB | Release `rarity-latest` |

- The table below calls `db_commits.json` small. By upload it was the second largest item.
- "About 100 of 120 MiB avoided" is probably too high for lasting growth. Trust the two-week re-measurement, not that figure.
- `kwm.js` was not a third writer: its call crashed (functions never imported), which failed the category and got it retried. It now throws a clear error instead.
- First-seen dates get slightly earlier for new listings (up to 21 h in the test), because the day's last commit is no longer a no-op one. They are closer to the truth.
- The index rebuild did not get faster in the test (323 s against 324 s). `build_viz_recent.js` did: 106 s to 18 s.

**Tested** by replaying 12 days of real history with and without the no-op writes, then building everything with old and new code. Identical: `recent.json`, all SKU files,
stats, rarity (same clock), and every index field except the dates above. The API and email pack differed only by `lastScrapedAt` and 0.0001 rarity rounding from the clock.

## What is growing

Data branch, 2026-10-10 to 2026-12-22, each path packed on its own:

| Path | MiB | Needed in git? |
|---|--:|---|
| `data/db/**` | 74.5 | Yes, but most of it is no-op rewrites (below) |
| `reports/common_listings_*.json` | 30.1 | No. Retired 2026-12-23 (step 3) |
| `viz/data/rarity.json` | 10.4 | No, only the latest copy is used |
| `reports/*.txt` | 2.4 | Run logs, 2,407 files |
| `db_commits.json`, `common_listings_commits.json`, `sku_links.json` | 2.3 | Small, leave |

## The main finding: files rewritten with only a new timestamp

Every scrape writes a new `updatedAt` into every database file it touches, even when no listing changed. In the big run of 2026-12-23 07:25 UTC, **409 files
were rewritten and 81 had a real change**.

| Period | Timestamp-only versions | Versions with real changes | `data/db` as is | Real changes only |
|---|--:|--:|--:|--:|
| 10-10 to 12-19 | 16,188 | 4,785 | 64.4 MiB | 11.8 MiB |
| 12-20 to 12-22 | 2,716 | 553 | 8.5 MiB | 2.6 MiB |

Skipping those writes would remove roughly **80%** of the largest item. No price history is lost, because nothing changed in those versions.

## Plan

### Step 1: stop the no-op writes (BUILT 2026-12-23)

Before writing, compare the new object with the file on disk, ignoring `updatedAt`, and skip the write when they match. Put the check in one place in
`src/tracker/db.js`, because three callers write these files: `finalize.js:17`, `category_scan.js:362` and `src/stores/kwm.js:359`.

**`updatedAt` also means "last scraped", but only one place needs that.** Every reader was checked on 2026-12-23:

| Reader | Effect of a skipped write |
|---|---|
| `tools/build_public_api.mjs:63` (`lastScrapedAt` per store) | **Goes stale. Needs the new file below** |
| `tools/build_viz_index.js:191` (`updatedAt` on live rows) | Would be older. The site never reads it. The auto-linker uses it only when a row has no first-seen date |
| `tools/build_viz_sku_cache.js:178,272` | None. It dates new price events, and those always come with a write |
| `finalize.js:20`, `category_scan.js:365` (dates on SKU upgrades) | None. They use the object in memory |
| `src/tracker/orphan_dbs.js:56` | None. It only writes when something changed |

**New file:** one small committed file mapping each database file to its last successful scrape, with one timestamp per run so it compresses well. Record success
only, so a failed or guarded category doesn't look fresh.

**What treats a commit as a scrape:** `build_viz_commits.js` lists one commit per file per day, and `build_viz_index.js` uses that list for two dates.

- **First seen** is not affected, because a new listing always changes the file.
- **Last live**, for removed rows, becomes the last commit that changed the file, which can be days before the bottle really went. It only fills `updatedAt` on
  removed rows, which nothing on the site reads.

`build_viz_recent.js` and the email pack compare listing contents between commits, so they should not notice.

**Likely bonus:** `build_viz_index.js` reads every listed version of every file, so fewer versions should shorten the 10 minute rebuild.

**Test:** build everything both ways from the same scrape and compare `index.json`, `recent.json`, the SKU files, rarity, stats, the email pack and the public API.
Only the timestamps above may differ.

### Step 2: move `rarity.json` to a Release asset (BUILT 2026-12-23)

Same pattern as `index.json` and `recent.json`: upload before the push, leave it out of the commit (`scripts/run_daily.sh:433`), and download it where it is needed:

- `.github/workflows/pages.yaml`, before the public API build. The site (`viz/app/state.js:30`) and that build both read it.
- `.github/workflows/send_email_pack.yaml`, which gets it from the checkout today and only downloads the SKU files. **Without this step, emails lose their rarity.**

### Step 3: stop committing `common_listings_*` (DONE 2026-12-23)

Pushed as `8f254ff694`, ahead of the planned two weeks: the lists, their commit list, the series bundles and their build step are gone. The first run without them is
the 11:25 PT big run of 2026-12-23, which also deletes the files from the data branch. They had added 25 MiB in the 30 days before.

### Step 4: not planned

A one-time `git filter-repo` could drop old copies of derived files, estimated at ~500 MiB. It rewrites every commit id and needs a force-push. The owner has said no
history rewrites, and on 2026-12-23 chose to leave this for later. If steps 1 to 3 work, it should not be needed for years.

What it could drop, all history, packed size on 2026-12-23: old stats lists 266 MiB, `index.json` 206, `viz/data/skus` 37, `rarity.json` 37, `db_commits.json` 23,
`recent.json` 17. `data/db` (220 MiB) is the price history and must stay. If it is ever done: once, after steps 1 and 2, with scrapes paused, a full backup, and a
check that every price matches before and after.

## Expected result

Steps 1 to 3 would have avoided about 100 of the 120 MiB in the table. Growth would fall to roughly 10 MiB a month at the pre-launch store count. Re-measure after two
weeks, since the larger store count has only a few days of data.

## Done when

An ordinary big run commits only files with real changes, `lastScrapedAt` is still right in the API, emails still show rarity, and two weeks of growth has been
re-measured. Then correct the forecast in root `CLAUDE.md`.

**Checked 2026-12-23** (big run `039fdc4077`, retry `c3d7ebfa21`, small runs `40e933bf65` and `6d9da45bf3`): all but the re-measurement pass.

- Store files committed: big run 111 (was about 410), retry 15 (was about 60), small 16 and 9 (was 56). In the first three runs, no file changed only its `updatedAt`.
- Full compressed size of the files each run wrote: big 4.43 to 1.92 MiB, retry 3.26 to 0.29, small 1.63 to 1.10-1.30.
- `sku_links.json` is now the largest single file: 0.78 MiB on each run that adds a link.
- Every store's `lastScrapedAt` in the live API equals `db_last_scraped.json`.
- Rarity reached the site and the emails (291 of 292 events; the other one, `780994`, had no score before the change either).
- One-off: Horseman whisky and rum were seeded about 12 h too new, because the guard rewrote those files in the seeding run. The next clean scan corrects it.
