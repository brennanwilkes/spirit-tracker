# Which stores belong on the small scrape

Written 2026-12-21 for handoff §2 of `docs/post-launch-handoffs.md`. The question is which stores sell allocated
bottles quickly enough that two big runs a day are not enough.

## Recommendation

- **Add `canadianliquor` and `bsw`.** Small runs use the VPN, and neither store has been scraped through it.
- **Keep all 8 current stores.** `colordevino` and `highlander` have little evidence behind them, but they cost 10-14 s each.
- **Launch stores:** the data cannot support adding any yet (under two days of history). The owner chose on 2026-12-22 to add
  five that have allocated bottles in stock: `thecrowncellars`, `liquorano`, `wowliquor`, `alwaysliquor`, `mixtale`. Re-run after
  about 2027-01-10 to decide whether they stay.
- **2026-12-24:** `beaconlanding`, `baseline` and `liquorexoutlet` added (owner), on stock and arrivals, not sell-through. Beacon: a
  Thomas H. Handy arrived that day (~118 s per scrape). Baseline: Blanton's Gold and Eagle Rare both arrived 12-22 (60 s). Liquor Ex
  Outlet: 8 core bottles at the lowest prices (14 s). No VPN run seen for any of the three yet. Next candidate: `liquorbarrel` (21 s).
- **2026-12-29:** `lime` (52 s) and `vinearts` (9 s) added: a `#/stats` sell-out bottle went within 3 days at each (Michter's 10 Rye 48 h, Bunnahabhain 12 CS
  58 h). Not seen on the VPN yet. Left on the big run: `kegncork` (Elijah Craig Barrel Proof 12 h; 42 s) and `bcl` (Bruichladdich 18 24 h; 98 s), both by owner
  ruling; `kwm` (four such bottles in 11-49 h, but an 11 min scrape); `strath` (one Chichibu cask, 3 min).

`.github/workflows/cron_tracker.yaml`, line 155:

```diff
-          STORES_SMALL_DEFAULT: "sierra_springs,craft_cellars,colordevino,liquorama,zyn,highlander,whiskydrop,maltsandgrains"
+          STORES_SMALL_DEFAULT: "sierra_springs,craft_cellars,colordevino,liquorama,zyn,highlander,whiskydrop,maltsandgrains,canadianliquor,bsw,thecrowncellars,liquorano,wowliquor,alwaysliquor,mixtale"
```

VPN test, after the edit is pushed (`mixtale` and `liquorano` are also untested on it):

```bash
gh workflow run cron_tracker.yaml -f mode=small -f vpn=true
```

It passes if the run log shows a working VPN and no store under `[[FAILED-STORES]]`. A store that fails on the VPN
would trigger a direct retry run after every small run, so take it off the list.

## The allocated list

Owner instruction: drop anything our data shows is common. Each bottle was checked against stock history from
2026-01-19 to 2026-12-21; the final list was left to Claude. For comparison, 31% of all bottles are gone within 7 days.

- **Core (ranks the stores):** Springbank, Hazelburn, Longrow 18 / 21 / 100 Proof, Kilkerran 8 Cask Strength and Heavily
  Peated, Blanton's, Weller, EH Taylor, Eagle Rare 10 / 17, Stagg, Thomas H. Handy, Van Winkle, Elmer T. Lee, Rock Hill
  Farms, Michter's 10 / Toasted / Barrel Strength, Larceny Barrel Proof, Jack Daniel's 10 / 12 / 14 and Barrel Proof Rye,
  Parker's Heritage, Heaven Hill 7 Bottled in Bond, Old Forester 1924 / Birthday, King of Kentucky, Four Roses Limited
  Edition, Willett Family Estate, Bomberger's / Shenk's, Chichibu single casks.
- **Limited (half weight, supporting evidence only):** Elijah Craig Barrel Proof, Little Book, Yoichi 10, Ichiro's Double
  Distilleries / Wine Wood / Mizunara / Limited Edition, Cadenhead single casks, GlenAllachie and Meikle Tòir cask
  editions, Two Brewers, Blood Oath, Woodford Master's Collection, Edradour 12 Cask Strength.
- **Dropped because they sit on shelves:** Kilkerran 12, Longrow Peated, Daftmill, Ichiro's Malt & Grain World, Chichibu
  Peated and Hint of Sherry 2026, Yamazaki, Hakushu, Hibiki, Port Ellen, Brora, Rosebank, Booker's, Jack Daniel's Single
  Barrel Barrel Strength, Midleton, cult rum, SMWS, Signatory.

| Bottle | Share of time in stock | Gone within 7 days |
|---|---|---|
| Kilkerran 8 Cask Strength | 4% | 5 of 7 |
| Michter's 10 bourbon | 7% | 8 of 10 |
| Springbank 10 | 16% | 8 of 10 |
| EH Taylor Small Batch | 17% | 10 of 17 |
| Eagle Rare 10 | 19% | 9 of 15 |
| Larceny Barrel Proof | 48% | 11 of 19 |
| Kilkerran 12 (dropped) | 77% | |
| Daftmill (dropped) | 98% | |

## Older stores (our own history)

An *arrival* is a core bottle coming into stock. Stock already there when tracking began and mass on/off glitches are
excluded, and gaps of up to 48 h count as one period in stock. *Gone within* counts only bottles that have since sold out.

| Store | Days tracked | Arrivals | Sold out | ≤13 h | ≤48 h | ≤7 d | Median days in stock | Arrival days | Last arrival | Scrape s | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `craftcellars` | 336 | 44 | 41 | 23 | 29 | 35 | 0.4 | 37 | 12-18 | 75 | Keep (small now) |
| `sierrasprings` | 336 | 75 | 66 | 14 | 24 | 40 | 4.0 | 48 | 12-19 | 88 | Keep (small now) |
| `liquorama` | 198 | 18 | 16 | 4 | 9 | 15 | 1.4 | 16 | 12-20 | 73 | Keep (small now) |
| `zyn` | 198 | 32 | 28 | 2 | 11 | 19 | 4.5 | 27 | 12-13 | 18 | Keep (small now) |
| `whiskydrop` | 198 | 11 | 9 | 3 | 6 | 9 | 1.0 | 8 | 12-13 | 9 | Keep (small now) |
| `maltsandgrains` | 336 | 13 | 11 | 1 | 5 | 6 | 4.0 | 12 | 12-20 | 20 | Keep (small now) |
| `canadianliquor` | 198 | 11 | 11 | 1 | 4 | 8 | 3.0 | 7 | 09-18 | 14 | **Add** |
| `bsw` | 336 | 19 | 15 | 4 | 6 | 8 | 5.0 | 11 | 11-28 | 180 | **Add** (weaker case) |
| `wineandbeyond` | 198 | 10 | 3 | 0 | 1 | 2 | 4.0 | 5 | 12-10 | 34 | No, next in line |
| `lime` | 198 | 34 | 22 | 0 | 1 | 5 | 16.0 | 20 | 12-20 | 51 | No: bottles linger |
| `kwm` | 336 | 5 | 4 | 1 | 2 | 4 | 1.3 | 3 | 12-09 | 682 | No: 11 min per scrape |
| `coop` | 326 | 7 | 7 | 0 | 0 | 0 | 16.0 | 1 | 03-10 | 208 | No: one arrival day |
| `vinearts` | 198 | 4 | 2 | 0 | 0 | 0 | 12.3 | 3 | 11-27 | 9 | No: none gone in 48 h |
| `colordevino` | 198 | 4 | 1 | 0 | 1 | 1 | 1.2 | 3 | 10-09 | 14 | Keep, weak (small now) |
| `highlander` | 198 | 2 | 1 | 0 | 0 | 0 | 29.5 | 2 | 10-21 | 12 | Keep, weak (small now) |

The other 18 active older stores had 0-3 core arrivals each. At most one per store sold out within 48 h (`bcl`, `strath`).
Three more of the 36 (Everything Wine, High Point, Sherbrooke) have been dropped as stores.

- **Small runs do catch what big runs miss.** At Sierra Springs, Craft Cellars, ZYN and Liquorama, 21 of 151 sold-out core
  bottles (14%) came and went without any big run seeing them.
- **`canadianliquor`:** 4 of 11 were gone within 48 h (Blanton's Original twice, at $109.99; Blanton's Green; Weller Antique 107).
  All 11 arrived between Jul 26 and Sep 18 and none since, so review it if it stays quiet. It costs 14 s.
- **`bsw`:** 5 of the 6 fast sales came from the 2026-11-28 release; four of those were gone in 12 h (EH Taylor Barrel Proof, Blanton's
  Gold, Michter's Toasted Rye, Eagle Rare 10). It pays off on release days only. It is also the slowest store worth adding, at 3 min.
  Three 2026 releases (George T. Stagg, William Larue Weller, Stagg 26B) are listed as sold out but never appeared in stock in our
  history: they sold between scans, or were never sold through the normal listing.
- **`wineandbeyond`:** normal prices and 8 core bottles in stock, but only 1 has sold out within 48 h. Add it next if that changes.
- **`lime`:** many arrivals at high prices, with a 16-day median. Two runs a day cover it.

### Sold-out listings, older stores

I ran eight searches per store (Springbank, Blanton's, Weller, Taylor, Eagle Rare, Stagg, Michter's, Chichibu) on 2026-12-21.
These show what a store has carried, not when or how fast it sold, so they support the ranking but do not set it. Many
stores return at most 10 results per search.

Sold-out core titles: `bsw` 51, `lime` 25, `strath` 12, `craftcellars` 10, `canadianliquor` 6, `vinearts` 6, `maltsandgrains` 5,
`wineandbeyond` 3, `willowpark` 2, `zyn` 2, `whiskydrop` 2. None at `vessel`, `vintage`, `arc`, `liquorwarehouse`,
`clbspirits`, `liberty`, `newdistrict`. `tudor` returned 404. The rest have a bot wall or no simple search and were not searched.

## Launch stores: PROVISIONAL until re-run after about 2027-01-10

These 79 stores have data only since 2026-12-20, and no core bottle has sold out at any of them yet. Nothing here
shows how fast they sell. This is a list to check, not a ranking.

| Store | Core in stock now | Sold-out core titles found | Scrape s | Note |
|---|---|---|---|---|
| `liquorexoutlet` | 8 | 2 (Blanton's Green, Weller SR) | 14 | On the small run since 2026-12-24 (owner). Rock Hill Farms $111.75, Blanton's $87.40, Eagle Rare $80.75 |
| `legacyliquorab` | 7 | 5 | 27 | Check. Some sold-out titles are bundles |
| `tagliquor` | 0 | 10 | 11 | Check. Everything allocated is sold out, so either it sells fast or the listings are old |
| `horsemanliquor` | 2 | 3 | 6 | Check. Cheapest scrape; Kilkerran Heavily Peated $71 / $79 |
| `parksideliquor` | 7 | 0 | 8 | Check. High prices, so bottles may linger |
| `wowliquor` | 5 | not searched (bot wall) | 19 | Check. VPN store |
| `liquorbarrel` | 4 | 0 | 21 | Check |
| `alwaysliquor` | 5 | not searched (bot wall) | 75 | Check. VPN store |
| `mixtale` | 5 | not searched (no simple search) | 73 | Check. Michter's 10 at $289 |
| `baseline` | 4 | 0 | 61 | On the small run since 2026-12-24 (owner). |
| `beaconlanding` | 3 | 3 | 118 | On the small run since 2026-12-24 (owner) |
| `johnb` | 3 | 0 | 170 | Check, slow. EH Taylor $100, Eagle Rare $69.91, Weller SR $43.39 |
| `southparkliquor` | 1 | 4 | 41 | Check |
| `francosliquor` | 0 | 3 | 49 | Check |
| `borderlinebottles` | 0 | 7 | 187 | Unlikely: slow, and the titles look like old one-offs |
| `midislandcoop` | 0 | 5 | 370 | Unlikely: about 6 min per scrape |
| `thecrowncellars` | 5 | not searched (bot wall) | 360 | Check (owner: definitely carries allocated bottles). Blanton's Original $110.99, Green, Gold, Shenk's; Jack Daniel's Barrel Strength Rye arrived 12-21. Slow: 6 min per scrape, VPN store |
| `liquorano` | 1 | not searched (no simple search) | 47 | Check (owner: probably carries them). Blanton's Gold $199.99 |

`cookstliquor` and `petris` have one core bottle each. The other launch stores have none in stock, and none
showed up as sold out at those I could search. 22 launch stores were not searched (bot wall or no simple search).

### Re-running it

The scripts and saved data are in `audit/small-scrape-2026-12/`, which is git-ignored and exists only on this machine.

1. Download the current `skus-latest` Release asset into an empty folder and unpack it. The copy in `.worktrees/data` can be stale.
2. `node spells.js <data worktree> <unpacked skus folder> spells.json`
3. Rebuild `runs.txt`: `git log --reverse --format='@%h %cI %s' --name-only -- data/db` in the data worktree.
4. `python3 count.py` prints the older stores and writes every store to `counts.json`; launch stores have `new: true`.
5. Add a launch store if several core bottles sold out within 48 h on more than one day. The owner is not fussed about run time (2026-12-22), so a slow scrape alone does not rule a store out.

## Cost per run

- The scrape in a small run takes about **88 s** of the 15-23 min total. Stores run five at a time, so the slowest one sets the time.
- `canadianliquor` should add almost nothing. `bsw` takes 176-180 s. `thecrowncellars` (360 s) becomes
  the slowest, so expect the scrape to take at least 6 min instead of 88 s.
- Most of the rest is the rebuild; `build_viz_index` alone takes about 10 min. That is where a faster run would come from.
- A run that finds no changes ends in 3-4 min. More stores means more changes, so more small runs will do the full rebuild.

## Limits

- History is 11 months at most, and about 6.5 months for many stores, including `canadianliquor`.
- Stores scraped only twice a day hide their fastest sales, so `canadianliquor` and `wineandbeyond` may be faster than shown.
- `highlander` had only 150 successful small scans and is often blocked, so its low count is partly missing data.
- `whiskydrop` and `maltsandgrains` joined the small list recently, so most of their history is from twice-daily scans.
