# Cask strength on `#/stats`: one broad core-range index

**BUILT 2027-01-01, not yet live** (goes live with the next tracker run after the commit). 50 bottles, approved by the owner bottle by bottle; the list is `BOTTLES.cs` in `src/utils/stats_index.js`. Arran Quarter Cask "Bothy" stays: the history shows repeat deliveries. The rest of this file is the background.

Written 2026-12-30. All counts and classifications below are from the data of that evening.

## What the owner asked for

- All the cask strength sets on `#/stats` are bad. Brands is the worst: "not at all a reflection of the core range cask strength offerings".
- Example: Laphroaig should **not** include super-aged bottles (the 28 year old). It **should** include 10 Cask Strength and Cairdeas.
- **Every tab uses the same broad index.**

## How it works today

| Tab | Source | Size |
|---|---|---|
| Prices, Cost | `BOTTLES.cs` in `src/utils/stats_index.js` (hand list) | 32 bottles, 85 listings |
| Stores | the same list (`storeLevels` in `tools/build_viz_stats.mjs`) | 32 bottles |
| Brands | name rule in `brandMaps`: `scotch && caskStrength && !odd && !special`, in stock, top 40 brands | 113 bottles |

`caskStrength` is `CASK_STRENGTH` in `src/utils/stats_classify.js`, matched on store names only.

## What is wrong, with causes

| Problem | Cause |
|---|---|
| Laphroaig tile is only the 25 and 28 year old | The rule has no age or price limit |
| Laphroaig 10 CS is on no tab | Not in `BOTTLES.cs`. Also sold out at every store on 2026-12-30 (batches 16 and 17: `115676`, `895297`, `u:86e41c7f`), and Brands draws only in-stock bottles |
| Cairdeas is on no tab | Not in `BOTTLES.cs`, and the names rarely say "cask strength". Live: `105540` (2024, 7 stores), `134013` (2025, 1), `153535` (15), `upc:501001900002` (2023, 1) |
| Ardbeg has no tile; Octomore, Arran Bothy are missing from Brands | Their names don't say "cask strength", though `BOTTLES.cs` has them |
| Redwood Empire and Blackened have tiles; Sheringham, Dry Fly and Milk & Honey are counted | `NOT_SCOTCH` / `OTHER_COUNTRY` miss them, so they read as Scotch |
| Macnair's Lum Reek is counted as GlenAllachie | Brand assignment |
| Brands is full of Diageo Special Releases, many aged or $400+ | `special release` is part of `CASK_STRENGTH` |

`tools/check_stats_lists.mjs` already has a pattern for Laphroaig 10 CS under `cs`, but the bottle was never added.

## Direction

- One definition feeds Prices, Cost, Brands and Stores. The obvious form is a rebuilt `BOTTLES.cs`, with the Brands map built from
  the resolved index instead of the name rule. The owner's standing rule is that cask strength bottles are hand-picked.
- "Broad" and "core range": the regular and recurring cask strength bottles of each distillery, every batch or year folded into one
  bottle. Sweep every brand, not only Laphroaig. Candidates come from the whole history, not only what is in stock today.
- Do not add a second classifier that could drift from the list.

## Owner's decisions, 2027-01-01

- **The test: the same product every year or batch, at about the same price, sold mainly on its strength.** Good examples (owner): GlenAllachie 10 CS, Ardbeg Corryvreckan, Aberlour
  A'bunadh. Batches and different skus are fine.
- **Diageo Special Releases: out, unless one passes that test.** From our data only Lagavulin 12 does (2022-2025, always 12 years, $230-250). Talisker (NAS, 8, 14; $120-260), Oban (10, 11, 12),
  Roseisle (12, 14) and Clynelish (12, 10) change age; Caol Ila and Glen Ord have one release each. Remove those six rows.
- **Hand-selected, nothing over about 18 years.** Laphroaig 25 and 28 are out: they sell on age. Laphroaig Cairdeas is the better pick, with 10 CS.
- **Keep Uigeadail, Corryvreckan and Octomore.**
- Assumed, not ruled: blends and non-Scotch are out; Brands still draws in-stock bottles only.


## Where to look and how to check

- `resolveIndexes`, `brandMaps`, `brandMap`, `corePrice`, `brandSearch` in `tools/build_viz_stats.mjs`. A tile tap runs a search, so
  check that the search still finds the tile's bottles when names share no "cask strength" wording.
- Check for two listings of one bottle that are not linked (the Cairdeas and 10 CS skus above).
- List what each tab counts: refresh `index.json` and `skus.tar.gz` from their Release assets into a staged root with
  `git archive origin/data data`, then call `loadHistory({ root, now, warn })` and `buildStats` and read `indexes` (id `cs`) and
  `stats.maps.cs`.
- After the change: `tools/check_stats.mjs` and `tools/check_stats_lists.mjs`. Update the `#/stats` section of `CLAUDE.md`.
- Fixing `NOT_SCOTCH` also moves the age and NAS maps: diff every index and map before and after.
