# `#/stats` rework plan

Settled by the owner on 2026-12-22 after eleven mockup rounds. **Stages 1-4 built the same day.** Left: stage 5 (retire the old pipeline two clean weeks
after launch).

**Design reference:** [`stats-rework-mockup-11.html`](stats-rework-mockup-11.html), one responsive page on real data to 21 Dec 2026. Where
this text and the mockup disagree, the mockup wins, except for the changes made after launch, which §2 describes. Earlier mockups and `stats-index-workshop.html` are superseded.

## Summary

- Seven tabs, one chart per tab, almost no text: **Price trends, BC vs AB, Cost, Brands, Stores, Sales, Sell-outs** (the first and last were Prices and Rare until 2026-12-23; the URLs still say `prices` and `rare`). A chart explains itself with a few words on its own marks, never a caption line.
- Built from the per-bottle history we already keep (`viz/data/skus/**`), so 2026 is included and no git walk is needed.
- One data file, 66 KB raw and 19 KB compressed. Today's page downloads a 1.3 MB bundle.
- Rebuilt from scratch on every run in a few seconds, so a deploy never pairs new page code with an older file. Nothing derived is committed except one small file a month.
- After two clean weeks, stop building and committing the old top-50/250/1000 reports.

**Effort:** about three sessions. 2.3-2.9% of the weekly limit with Sonnet building and Opus directing, or 3.2-4.0% with Opus alone (§7).

## 1. Design rules

- iPhone first (about 80% of use), then iPad, then desktop. Page width stops at 980 px.
- **One visualization per tab.** Scrolling is only for one tall chart, never to reach a second one. The stock counts above Prices are the exception.
- **Nothing important behind a tap, and no hover at all.** A tap on a store dot or calendar square shows details as a bonus.
- Tabs and pickers copy `.storeTabs` / `.storeTab` (`viz/app/store_page/store_page.css`), wrapped so every option is visible. Chips copy `.btn`.
- Blue is BC and orange is Alberta, everywhere. Green is cheap and red is pricey.
- Say "pricier" and "selection", never "dearer" or "range". Ages always carry "year" or "yr". Ranges use a spaced hyphen ("21 - 24 year");
  15 and 16 are "15/16". No em or en dashes in labels.
- Percent change only on Prices. Whisky / rum / gin are the only categories.

## 2. The tabs

| Tab | Chart | Choices |
|---|---|---|
| **Prices** | Bottles in stock for whisky, rum, gin. Below: percent price change since April, named by floating labels | Spirits; Whisky by age (10, 12, 15/16, 18, 21 - 24, 25 - 30); Islay; Other Scotch; Rum; Gin |
| **BC vs AB** | Bars: how much cheaper the same bottles are in Alberta. Brighter = more of the bottles agree | Indexes; Brands (these go both ways) |
| **Cost** | One row per index: every bottle a dot, BC over Alberta, stacked slightly where they pile up; a line through each side carries a tag with the typical price (picked 2026-12-23 after four rounds of prototypes) | None |
| **Brands** | Tile map: size and % = share of shelf spots, colour = typical price of the core range (no special releases, no indie bottlings, 700/750 mL only, the middle one of all shops' prices: `corePrice`), one green-grey-red bar with real prices at both ends; grey is $10 per year of age for the age groups (the oldest age in the range), else the group's middle price. A tap searches the brand plus what its bottles on that map share ("Glenfiddich 12"). | Every index, plus Whisky, Indie, SMWS by distillery (in stock only) |
| **Stores** | Scatter: cheap to the right, big selection at the top, dot size = bottles of the chosen kind that no other store has ever had (scaled to the tab's largest; all alike when no store has more than 2), dot colour = province | All, whisky, gin, rum, every fixed index |
| **Sales** | Calendar, January to December, one line per store, with a Today marker. Colour = % off x % of the store on sale | None |
| **Rare** | Lines: share still on the shelf 0-90 days after arriving, up to 9 products, each named on its line, plus a dashed "Market average"; Campbeltown over 30 days | Campbeltown, Scotch, World, Allocated bourbon, Classic bourbon, Bottlers |

Series shown:

- **Islay:** Bowmore, Laphroaig, Ardbeg, Bruichladdich, Kilchoman, Bunnahabhain. **Other Scotch:** Macallan, Benromach, Glenfarclas, GlenAllachie,
  Highland Park, Arran, Compass Box. **Rum:** Appleton, El Dorado, Worthy Park, Bira, Planteray, Mount Gay,
  Black Tot. **Gin:** Tanqueray, Bombay, Hendrick's, Botanist, Roku, Empress, Sheringham.
- **BC vs AB brands:** the Scotch ones, the first four rums, Old Pulteney, Glen Scotia, Kavalan and Craigellachie. Craigellachie has 2 matched bottles, so no bar until it
  has 3. Kilkerran was wanted, but no Kilkerran bottle was sold in both provinces in the past year.
- **Sell-out (since 2027-01-01 a rule picks the lines: `docs/handoffs/sellouts-rule.md`, last section; the rest of this point is history, reworked 2026-12-29):** one line per product. Editions of one release are one product; everything else is one canonical SKU, because "E.H. Taylor" had mixed
  Small Batch (17 arrivals) with Barrel Proof (4) and "Longrow" a permanent bottle with rare ones. Owner's picks (`SELL_PINS` in `src/utils/stats_index.js`) are drawn once
  3 arrivals have sold out or been watched for 60 days. A line is one product or one collection of editions, never two bottles under one label.
  Reworked again the same day: 12-13 lines per tab, a legend and a stretched axis were too busy, and four rounds of other chart types were rejected. The owner chose every bottle (at most 9 per tab),
  with names on the lines and an even axis. Spots that filled themselves (3+ stores, 5+ arrivals, $50+, in stock at most 70% of the time, fastest first) are switched off (`SELL_OPEN`); the build log lists who would qualify.
  Bottlers are a chosen eight; the Laings, Elixir, Rattray and Boutique-y sell slowly, Berry Bros and Carn Mor arrive too rarely. "All others" is all whisky that is not indie.
  Single casks were tried for Kilchoman and Benromach and left out: about 66% remain after 90 days, no faster than ordinary whisky.
- **Lines on Prices and Rare are lightly smoothed when drawn** (`charts.js`); both ends stay exact, so printed figures are the real ones.
- **Named stores on the scatter (fixed, no picker):** the site's `FAVOURITE_STORE_IDS`, plus BSW, Craft Cellars, Co-op World of Whisky, Liberty, Sierra Springs, Vintage
  Spirits, ARC Liquor and Whisky Drop.

Tried and rejected, do not bring back: headline findings, an overview tab, bottom tables, province / spirit toggles, dropdowns for picking a line,
index contents, single-bottle charts (they belong on the item page), store price rankings, side-by-side store grids, new-and-gone bars, numbers in
calendar squares, a list under the scatter, pink or blue tiles on the brand map, several columns on Cost, mirrored curves on Cost, gradient strips or solid range bars on Cost, a sideways calendar on phones.

**Phone layout:** lines, gridlines and axes run the full width with labels floating over them. Each chart takes the height the screen has left, so
pages do not scroll. The Stores scale covers about 80% of stores on a phone; the rest sit on its edge.

## 3. Indexes

| Index | Bottles now | How membership works |
|---|---|---|
| Whisky | 2,077 | Any whisky at 3+ stores, $50 to $1,000 |
| 10 / 12 / 15/16 / 18 / 21 - 24 / 25 - 30 year | 36 / 64 / 58 / 34 / 32 / 50 | Every official Scotch bottling of that age, not cask strength, at 2+ stores. One province is enough. Sherry versions stay |
| NAS, Cask strength | 61, 50 | Hand-picked lists. Cask strength was rebuilt 2027-01-01: `docs/handoffs/cask-strength-index.md` |
| Gin, Rum | 36, 40 | Hand-picked samples. No flavoured or bottom-shelf rum |
| Indie | 1,258 | Everything from a fixed list of bottlers, $50 to $1,000. Bottles rotate |
| SMWS | 223 | Everything from SMWS. Bottles rotate |

Indie and SMWS counts include sold-out bottles, because their price history still counts. Yearly releases (A'bunadh, Octomore, Cairdeas) are one entry
gathering every edition. The lists and match patterns are in the appendix.

**At build time these become one committed file, `src/utils/stats_index.js`, holding real SKUs** for every index except Whisky, Indie and SMWS. A name
pattern is only a way to draft the list. Refresh it once a year, or when a check reports a new official bottling at 5+ stores.

## 4. Measurement rules

Each rule fixes an error found while testing.

1. **Price change.** Compare a bottle only with its own last price at the same store. A new store or a sell-out therefore moves nothing, and a bottle that
   returns at a new price counts. Each week, average the changes within each store, then average the stores weighted by bottles, **capped at 20 per
   store**, because BSW's July cuts (about 1,000 bottles) otherwise pull whisky to -1.7% alone. **A new store's changes count only after 60 days of
   tracking**: RMWSB was first seen on 6 June, apparently mid-sale, and its prices going back up about 20% on 6 July read as a market rise.
2. **A price move counts once it has lasted 35 days**, back-dated to the day it began. This keeps sales out of the line. The newest five weeks therefore look flat.
3. **Our own price-basis changes are not price moves.** Older prices are restated onto today's basis, so no line, store level or sale sees a step.
   `tools/lib/stats_history.mjs` holds the list: `RESTATE` (a whole store by one factor over a period: the five stores that lost their 5% GST on
   2026-12-22, Sierra Springs' tax-in days in February) and `STEP` (only bottles that moved by a listed ratio in one run: Strath's Whisky Folk prices on
   2026-02-23, Silver Springs' mixed old feed on 2026-12-20). **Add a row whenever an adapter's price basis changes.** As a safety net, a store whose bottles
   mostly move by one identical ratio, to a level not seen in the 45 days before, and stay there is rescaled too, with a WARN.
4. **Lines start 13 April 2026.** Earlier data holds a Tudor sale, a parser change at Strath and the arrival of gin.
5. **BC vs AB and Cost** use only bottles sold in both provinces, at 3+ stores in total. Compare the middle price in each. Indexes use the mean gap,
   brands the median. An index or brand needs 3 matched bottles.
6. **Store price level** = average difference from the middle price of each bottle sold at 3+ stores. It needs 5 such bottles for All / whisky / gin /
   rum and 3 for an index.
7. **Sale.** A bottle's cut of 3%+ that returns to 98% of the old price, or sells out, within 60 days. A store sale needs 12+ such bottles and 5%+ of the
   shelf starting within 3 days, 60%+ of the batch settled and 25%+ back at the old price. A permanent cut is never a sale, and a running sale stays hidden until it ends.
   A store on some sale more than half the year (BCL, Vessel) shows only batches 1.3x its usual size.
8. **Calendar years fold together.** Every year is laid over one January to December of 52 weeks by date, and each square is the average over the years
   that week was fully watched. A sale one week off from last year's shows half strength in both weeks. Weeks not reached, partly watched or unsettled
   are left out, so a new January does not fade last year. `saleYear` in the mockup is the reference (8 cases tested).
9. **Store outages are not sell-outs.** A store is down from a 40%+ fall in its live count in one day until it is back to 80%; a 60%+ jump in a day is a
   catalogue coming back. Ignore arrivals in that window, and treat a bottle lost to one as "last seen", not sold. Dropped stores work the same way.
   This moved "All others" from 65% to 58% left after 90 days, and Booker's from 59% to 73%.
10. **Sell-out curves** count each arrival at each store, including restocks, at least 14 days after that store was first tracked. A bottle back within 7 days never left:
    many shops drop one for 4-7 days and relist it at the same price, and at the old 3-day limit BSW's flicker made Lagavulin Offerman read 0% (2026-12-29).
    A bottle that comes and goes between two midnights counts too, unless more than 40 do so at one store that day (a glitch). Bottles still on the shelf are
    handled as unfinished, not as survivors. Which products are drawn: the "Sell-out" bullet above.
11. (Rare landing calendar: removed 2026-12-22.)
12. **Site-wide rules still apply:** hidden listings, collision splits, canonical SKUs, changes of 2 days or less ignored, no data is `null` and never zero.

**How far to trust the lines** (13 Apr to 21 Dec 2026, so eight months, not a year):

| | Line | Only the 16 stores tracked in April | 90% range, resampling stores |
|---|---|---|---|
| Whisky | -0.6% | -0.5% | -1.4 to +0.1 |
| Gin | +0.3% | +0.3% | -0.2 to +0.8 |
| Rum | +0.6% | +0.4% | 0.0 to +1.3 |
| 10 year | -1.0% | -0.9% | -2.2 to 0.0 |
| 12 year | -1.0% | -1.1% | -2.2 to 0.0 |
| 18 year | +0.5% | +0.1% | -0.2 to +1.2 |

So prices are flat to within about a point; none of these is a clear market move yet. Doubling the new stores' prices changes no line. A plain average of
shelf prices would have shown -8% for whisky and -7% for rum, all of it from new stores and changing stock.

**Sierra Springs' 5% fall (28 May to 17 June) is real.** Checked 2026-12-22: it came in separate batches on 2, 10 and 17 June, with no code change between 26 May
and 7 August. Without that store, 10 year is -0.5% and 12 year -0.4%.

Known limits: Springbank rests on 21 arrivals and most rare names on 20-55, so their curves move in steps. "Sold nowhere else" counts any missed link as an exclusive.

## 5. Data and build

**Source.** `viz/data/skus/**` is already restored and updated every run, and can itself be rebuilt from `data/db/**` in git. Names and links come from
`index.json`, `sku_links*.json`, `sku_collisions.json` and `sku_hidden.json`.

**New tool: `tools/build_viz_stats.mjs`**, run on big runs only, after `auto_link_classify.mjs`. It recomputes everything each time, so there is no
stored state to go wrong and a link fix also corrects the past. Measured on this machine: about 3 s for prices, stores and gaps, and 2 s for sell-out and brand
maps, each including loading the history. More stores and years will slow it, but it starts far below the current build's 44 s.

**Output: one file, `viz/data/stats.json`** (outside `viz/data/stats/`, so the old bundles' release step never picks it up), shipped as the Release asset `stats-latest` and staged by `pages.yaml`. 55 KB raw,
17 KB compressed, about 4 s to build.

| Part | Raw size |
|---|---|
| Stores: price level and selection per index | 28 KB |
| Brand maps | 12 KB |
| Index lines, price curves, gaps | 10 KB |
| Brand lines and gaps | 8 KB |
| Everything else (sales, sell-out, dates) | 10 KB |

Only the weekly lines grow with time, by roughly 15 KB raw a year. Loading is one request, and switching tabs needs no more.

**Monthly record (additive only).** On the first big run of a month, copy that file to `data/stats_history/YYYY-MM.json` on the data branch and commit it, about
0.8 MB raw a year. The tool never overwrites one. The history can always be recomputed, but it shifts as links improve; this keeps what
the page said at the time. No 2026 backfill is needed, since the lines already cover it.

**Brand table: `src/utils/brands.js`.** Curated: display name, match patterns, distillery or bottler. The prototype leaves 14-39% of shelf spots in some maps
without a brand. Built: 0-5% in the age maps, whisky 10%, rum 11%,
indie 11%, gin 18%. What is left is a long tail too small to show on the map. `tools/check_stats_lists.mjs` checks the lists and brands; `tools/check_stats.mjs` tests the
rules in §4.

**The old pipeline was removed 2026-12-23**, ahead of the planned two weeks, on the owner's word: the nine `common_listings` reports, their commit
list, `build_viz_stats_series.js` and the Release `stats-series-latest`. `build_common_listings.js` stays as a hand-run tool, because
`tools/rank_discrepency.js` reads its output. Past reports stay in git. They added 25 MiB to the repo in the 30 days before.

## 6. Build order

| Stage | Work | Done when |
|---|---|---|
| 1. Lists | `stats_index.js` and `brands.js`, with a check tool | Every index matches the counts in §3 or the difference is explained; under 10% of shelf spots unbranded; owner has read the lists once |
| 2. Data | `build_viz_stats.mjs`, monthly record | Figures match the mockup within rounding on the same data. Tests prove: doubling every new store's prices moves no line, a store first seen mid-sale moves no line, one store repricing cannot move whisky by more than its cap, a basis change is ignored, an outage is not a sell-out, the 8 calendar cases |
| 3. Page | Replace `stats_page.js` and its folder. Plain SVG and CSS as in the mockup, no Chart.js. Tab and picker in the URL | Checked headless at 390, 820 and 1280 px in both themes, every tab and choice; no sideways scroll; missing file shows an error, no fallback |
| 4. Launch | `run_daily.sh` and `pages.yaml`; re-enable the nav tab and search-page button | One real big run produces the file and the live page reads it |
| 5. Clean-up | Retire the old pipeline; update `CLAUDE.md` and `stats-series-bundles.md` | Done 2026-12-23 |

It can start any time. In stage 4, the data file has to be on the Release before the page goes live, and page code only goes live after the next tracker run.

## 7. Effort

From `~/.claude/docs/forecast.py`, meter-adjusted line, for stages 1-4:

| Option | Weekly limit | 5-hour limit |
|---|---|---|
| Three Sonnet agents, Opus directing and reviewing | 2.3-2.9% | 16-19% |
| Opus alone | 3.2-4.0% | 21-27% |

About three sessions. Use Sonnet for stages 1 and 2, where tests define success; the page mostly ports the mockup. Owner time: one read of the
lists and one look on a phone. Stage 5 is small and separate.

## 8. Risks

| Risk | Handling |
|---|---|
| A bottle lands in the wrong index or brand | SKU lists instead of name patterns, conflict check, one owner read-through |
| A scraper or tax change reads as a market move | Rule 3, plus the 20-bottle cap |
| A wrong bottle link creates a false gap or a false "cheapest" | Middle prices, a cap on single differences (±60%), 3-bottle minimum |
| An outage reads as a wave of sell-outs | Rule 9 |
| History cache stale or missing | The build stops with an error if the newest event is over 48 h old; the previous Release file stays live |
| New stores have little history | Lines are unaffected; sales need about a month of tracking before a store appears |

## Appendix: match patterns from the prototype

Drafts for building the SKU lists in stage 1, kept here because the prototype itself is not in the repo. Each entry is
`[label, must match, must not match]`, tested against every store's name for the bottle with accents removed; half the names must match. Some entries have
no bottle in stock now.

### NAS

```js
[['Laphroaig Quarter Cask',/laphroaig.*quarter cask/i],
  ['Laphroaig Select',/laphroaig.*select/i],
  ['Laphroaig Lore',/laphroaig.*\blore\b/i],
  ['Bruichladdich Classic Laddie',/classic laddie/i],
  ['Kilchoman Machir Bay',/machir bay/i,/cask strength/i],
  ['Kilchoman Sanaig',/sanaig/i,/cask strength/i],
  ['Auchentoshan Three Wood',/auchentoshan.*three wood/i],
  ['Talisker Storm',/talisker.*storm/i],
  ['Oban Little Bay',/oban.*little bay/i],
  ["Glenlivet Founder's Reserve",/glenlivet.*founder/i],
  ['Glenlivet Caribbean',/glenlivet.*caribbean/i],
  ['Tamnavulin Double Cask',/tamnavulin.*double/i],
  ['Tamnavulin Sherry Cask',/tamnavulin.*sherry/i],
  ['Tomatin Legacy',/tomatin.*legacy/i],
  ['Glenfiddich Fire & Cane',/fire (&|and) cane/i],
  ['Deanston Virgin Oak',/deanston.*virgin oak/i,/cask strength/i],
  ['Glen Scotia Double Cask',/glen scotia.*double cask/i],
  ['Longrow Peated',/longrow.*peated/i],
  ['Smokehead',/smokehead/i,/high voltage|rum|sherry|twisted|tequila/i],
  ["Glen Garioch Founder's",/glen garioch.*founder/i],
  ['Bunnahabhain Stiùireadair',/bunnahabhain.*st(i)?u/i],
  ['Bunnahabhain Toiteach',/toiteach/i],
  ['Bruichladdich Organic',/bruichladdich.*organic/i],
  ['Laphroaig Elements',/laphroaig.*elements/i],
  ['Talisker Port Ruighe',/port ruighe/i],
  ['Talisker Distillers Ed.',/talisker.*distiller'?s'? edition/i],
  ['Lagavulin Distillers Ed.',/lagavulin.*distiller'?s'? edition/i],
  ['Dalmore Cigar Malt',/dalmore.*cigar/i],
  ['Dalmore Port Wood',/dalmore.*port wood/i],
  ['Jura Seven Wood',/jura.*seven wood/i],
  ['Lindores 1494',/lindores.*1494/i],
  ['Arran Robert Burns',/arran.*burns/i],
  ['Arran Barrel Reserve',/arran.*barrel reserve/i],
  ['Arran Sauternes',/arran.*sauternes/i],
  ['Arran Port Cask',/arran.*port cask/i],
  ['Lagg Kilmory',/lagg.*kilmory/i],
  ['Lagg Corriecravie',/corriecravie/i],
  ['Glen Scotia Victoriana',/victoriana/i],
  ["Glenrothes Maker's Cut",/glenrothes.*maker/i],
  ['Tullibardine Sovereign',/tullibardine.*sovereign/i],
  ['Tullibardine 225',/tullibardine.*225/i],
  ['Tullibardine 228',/tullibardine.*228/i],
  ['Tullibardine 500',/tullibardine.*\b500 sherry/i],
  ['GlenDronach Port Wood',/glendronach.*port wood/i],
  ['Glenglassaugh Sandend',/sandend/i],
  ['Glenglassaugh Portsoy',/portsoy/i],
  ['Glenturret Triple Wood',/glenturret.*triple wood/i],
  ['Meikle Tòir Original',/meikle toir.*original/i],
  ['Smokehead Sherry Bomb',/smokehead.*sherry bomb/i],
  ['Ardnamurchan AD/',/ardnamurchan ad\/?(?!.*(cask|midgie|sherry|paul|cs\b))/i],
  ['Lochlea Our Barley',/lochlea.*our barley/i],
  ['Ardnahoe Infinite Loch',/ardnahoe.*infinite/i],
  ['Ardnahoe Bholsa',/bholsa/i],
  ['Cù Bòcan Signature',/cu bocan.*signature/i],
  ['Glasgow 1770 Original',/1770.*original/i],
  ['Raasay Hebridean',/raasay.*hebridean/i],
  ['Bladnoch Vinaya',/vinaya/i],
  ['Clydeside Stobcross',/stobcross/i],
  ['The Hearach',/hearach/i,/oloroso|fino|amontillado/i],
  ['Tomintoul Peaty Tang',/peaty tang/i],
  ['Torabhaig Allt Gleann',/allt gleann/i,/batch strength/i],
  ['Torabhaig Cnoc na Mòine',/cnoc na moine/i],
  ['Scapa Glansa',/glansa/i],
  ['Ncnean Organic',/ncnean.*organic/i,/cask strength/i],
  ['Glenmorangie X',/glenmorangie x\b/i],
  ['Old Pulteney Harbour',/pulteney.*harbour/i],
  ['Glencadam Origin 1825',/glencadam.*1825/i],
  ['Compass Box Peat Monster',/peat monster/i,/cask strength/i],
  ['Compass Box Orchard House',/orchard house/i],
  ['Compass Box Nectarosity',/nectarosity/i],
  ['Compass Box Crimson Casks',/crimson casks/i],
  ['Compass Box Spice Tree',/spice tree/i]]
```

### Cask strength

```js
[["Aberlour A'bunadh",/bunad?h?/i,/alba|bunnahabhain/i],
  ["A'bunadh Alba",/bunad.*alba/i],
  ['Glenfarclas 105',/glenfarclas.*\b105\b/i],
  ['Ardbeg Uigeadail',/uigeadail/i],
  ['Ardbeg Corryvreckan',/corryvreckan/i],
  ['Lagavulin 12 CS',/lagavulin.*\b12\b/i],
  ['Bunnahabhain 12 CS',/bunnahabhain.*cask strength/i],
  ['GlenAllachie 10 CS',/glenallachie.*(cask strength|batch)/i],
  ['GlenDronach CS',/glendronach.*cask strength/i],
  ['Highland Park CS',/highland park.*cask strength/i],
  ['Kilchoman CS',/kilchoman.*(batch|cask) strength/i],
  ['Arran CS',/arran.*(quarter cask|cask strength)|machrie moor.*cask strength/i],
  ['Octomore',/octomore/i],
  ['Ardnamurchan CS',/ardnamurchan.*cask strength/i],
  ['Tamdhu Batch Strength',/tamdhu.*batch/i],
  ['Glengoyne CS',/glengoyne.*cask strength/i],
  ['Benromach CS',/benromach.*cask strength/i],
  ['Deanston Virgin Oak CS',/deanston.*cask strength/i],
  ['Edradour CS',/edradour.*cask strength/i],
  ['Laphroaig 10 CS',/laphroaig.*\b10\b.*(cask strength|batch)/i],
  ['Springbank 12 CS',/springbank.*12.*cask strength/i],
  ['Macallan 12 110 Proof',/macallan.*110 proof/i],
  ['Arran Bothy',/arran.*bothy/i],
  ['Lochlea CS',/lochlea.*cask strength/i],
  ['Raasay CS',/raasay.*cask strength/i],
  ['Ardnahoe CS',/ardnahoe.*cask strength/i],
  ['Ncnean CS',/ncnean.*cask strength/i,/sponge/i],
  ['Tomatin CS',/tomatin.*cask strength/i],
  ['Tullibardine Murray',/tullibardine.*murray.*cask strength/i],
  ['Talisker Special Release',/talisker.*(special release|tidal churn)/i],
  ['Roseisle Special Release',/roseisle/i],
  ['Oban Special Release',/oban.*special release/i],
  ['Clynelish Special Release',/clynelish.*(special release|12yr 2022)/i,/\b18\b/],
  ['Caol Ila Special Release',/caol ila.*special release/i],
  ['Glen Ord Special Release',/glen ord.*special release/i],
  ['Glendullan Special Release',/glendullan.*special release/i]]
```

### Gin

```js
[['Tanqueray',/tanqueray/i,/ten\b|no\.? ?10|rangpur|sevilla|royale|malacca|0\.0/i],
  ['Tanqueray No. Ten',/tanqueray.*(ten\b|no\.? ?10)/i],
  ['Bombay Sapphire',/bombay/i,/east|sunset|bramble|citron|premier|murcian/i],
  ['Beefeater',/beefeater/i,/\b24\b|pink|orange|crown/i],
  ["Gordon's",/gordon/i,/pink|macphail|orange|lemon|sloe/i],
  ["Hendrick's",/hendrick/i,/oasium|neptunia|orbium|another|flora|lunar|cabaret|absinthe|grand/i],
  ['Empress 1908',/empress/i,/rose|cucumber|cocktail|oak|elder/i],
  ['Sheringham Seaside',/sheringham.*seaside/i],
  ['The Botanist',/botanist/i,/cask|rested|aged|hebridean/i],
  ['Aviation',/aviation/i],
  ['Roku',/\broku\b/i,/sakura|sencha/i],
  ['Drumshanbo Gunpowder',/drumshanbo/i,/orange|citrus|brazil|pineapple/i],
  ['Citadelle',/citadelle/i,/jardin|yuzu|rouge|old tom|reserve/i],
  ['Isle of Harris',/harris/i],
  ['Glendalough Wild',/glendalough/i,/rose/i],
  ['Nikka Coffey',/nikka.*coffey/i],
  ['Gin Mare',/gin mare/i,/capri/i],
  ['Sipsmith',/sipsmith/i,/lemon|sloe|v\.?j|strawberr/i],
  ["Dillon's Dry 7",/dillon.*\b7\b/i],
  ['Boodles',/boodles/i,/rhub|mulb/i],
  ['Plymouth',/plymouth/i,/sloe|navy/i],
  ["Hayman's",/hayman.*london dry/i],
  ['Fords',/\bfords\b/i,/officer|sloe/i],
  ['No. 3',/no\.? 3 london/i],
  ['Ungava',/ungava/i],
  ['Monkey 47',/monkey 47/i,/sloe|distiller/i],
  ['Malfy Originale',/malfy.*original/i],
  ['Bulldog',/bulldog/i],
  ["Martin Miller's",/martin miller/i],
  ['Brockmans',/brockman/i],
  ['Caorunn',/caorunn/i,/rasp|highland/i],
  ['Edinburgh',/edinburgh gin/i,/rhub|rasp|cannon|seaside|elder|orange/i],
  ['Four Pillars',/four pillars.*rare/i],
  ['Ki No Bi',/ki no bi/i,/sei|tea/i],
  ['Silent Pool',/silent pool/i],
  ['Opihr',/opihr/i],
  ['Whitley Neill',/whitley.*(original|london dry)/i],
  ["Broker's",/broker'?s/i],
  ['Eau Claire Parlour',/eau claire.*parlour/i],
  ['Wallflower',/wallflower/i],
  ['Tanqueray Rangpur',/tanqueray.*rangpur/i],
  ['Citadelle Jardin',/citadelle.*jardin/i]]
```

### Rum

```js
[['Appleton Signature',/appleton.*signature/i],
  ['Appleton 8',/appleton.*\b8\b/i],
  ['Appleton 12',/appleton.*(\b12(?!\d)|rare cask)/i],
  ['Appleton 15',/appleton.*\b15\b/i],
  ['El Dorado 8',/el dorado.*\b8\b/i],
  ['El Dorado 12',/el dorado.*\b12\b/i],
  ['El Dorado 15',/el dorado.*\b15\b/i],
  ['El Dorado 21',/el dorado.*\b21\b/i],
  ['Flor de Caña 7',/flor de cana.*\b7\b/i],
  ['Flor de Caña 12',/flor de cana.*\b12\b/i],
  ['Flor de Caña 18',/flor de cana.*\b18\b/i],
  ['Havana Club 7',/havana.*\b7/i],
  ['Mount Gay Eclipse',/mount gay.*eclipse/i],
  ['Mount Gay Black Barrel',/mount gay.*black barrel/i],
  ['Mount Gay XO',/mount gay.*\bxo\b/i],
  ['Diplomático Exclusiva',/diplomatico.*exclusiv/i],
  ['Diplomático Mantuano',/mantuano/i],
  ['Zacapa 23',/zacapa.*\b23\b/i],
  ['Planteray 3 Stars',/(plantation|planteray).*(3|three) star/i],
  ['Planteray 5',/(plantation|planteray).*\b5\b/i],
  ['Planteray XO',/(plantation|planteray).*(20th|\bxo\b)/i],
  ['Planteray OFTD',/o\.?f\.?t\.?d/i],
  ['Smith & Cross',/smith (&|and) cross/i],
  ['Black Tot',/black tot.*(finest|caribbean)|^black tot rum/i],
  ['Bacardi 8',/bacardi.*\b8\b/i],
  ['Matusalem 15',/matusalem.*\b15\b/i],
  ['Angostura 7',/angostura.*\b7/i],
  ['Appleton 21',/appleton.*\b21\b/i],
  ['Bacardi 10',/bacardi.*\b10\b/i],
  ['Ron Abuelo 7',/abuelo.*\b7/i],
  ['Ron Abuelo 12',/abuelo.*\b12/i],
  ['Barceló Imperial',/barcelo.*imperial/i],
  ["Doorly's 12",/doorly.*\b12/i],
  ["Doorly's XO",/doorly.*\bxo\b/i],
  ['Hampden 8',/hampden.*\b8\b/i],
  ['Brugal 1888',/brugal.*1888/i],
  ['Don Papa',/don papa/i,/masskara|rye|sherry|port|10/i],
  ['Dictador 12',/dictador.*\b12/i],
  ['Santa Teresa 1796',/santa teresa.*1796/i],
  ['Kirk & Sweeney 12',/kirk.*sweeney.*(12|reserva\b)/i],
  ["Pusser's Blue Label",/pusser/i,/15|gunpowder|proof|spiced/i],
  ['Goslings Black Seal',/gosling.*black seal/i,/151/],
  ['Eminente',/eminente/i],
  ['Botran 18',/botran.*(18|solera)/i]]
```

### Filters for the age indexes: bottlers, blends, not Scotch, odd sizes, cask strength

```js
export const IB=/signatory|gordon (&|and) macphail|\bg&m\b|cadenhead|duncan taylor|douglas laing|old particular|old malt cask|hunter laing|boutique-?y|berry bro|adelphi|single malts of scotland|elixir dist|north star|blackadder|murray mcdavid|wemyss|carn mor|chieftain|provenance|first editions|connoisseurs choice|james eadie|claxton|thompson bros|whisky ?sponge|maltbarn|samaroli|wilson (&|and) morgan|rattray|cooper'?s choice|dram mor|valinch|watt whisky|little brown dog|living souls|lagmore|decadent d|equinox (&|and) solstice|teuchter|old orkney|single cask nation|moonbroch|brave new spirits|hepburn'?s|master of malt|the\s+agency|fruitful spirits|sansibar|whiske?y blues|the blues|\bfable\b|wormtub|seaweed (&|and) aeons|aerolite|liquid treasures|dramfools|cut point|tri carragh|macbeth act|bedford park|rare find|smos |\bxop\b|xtra old particular|port askaig|violets|la maison du|mac talla|house of hazelwood|black bull|jack o barrel|ferg (&|and) harris/i;
const BL=/johnnie walker|chivas|ballantine|royal salute|dewar|grant'?s|famous grouse|blended|whyte|islay mist|lismore|j&b|cutty|catto|old parr|buchanan|hankey|deluxe|bell'?s|scarabus|label/i;
const NOTSC=/gibson|crown royal|high west|crn57|irish|bourbon|rye|canad|japan|kavalan|amrut|paul john|welsh|penderyn|bushmills|redbreast|teeling|jameson|india|taiwan|australia|starward|midleton|rum\b|knappogue|writers|tullamore|kentucky|american|glen breton|shelter point|two brewers|lohin|macaloney|yamazaki|hakushu|hibiki|nikka|stalk|sweden|mackmyra|english|gold cock|armorik|kornog|breton|nomad outland|shinobu|masahiro|millstone|bimber|wiser|alberta|great plains|century reserve|whistle ?pig|barrell craft|knob creek|pike creek|el dorado|grace o|temple bar|dutch/i;
const odd=/\b(50|100|200|350|375|500)\s*ml|mini|gift|\bset\b|pack|1\.14|1\.75|1\.5 ?l|\b1 ?l(itre|iter|t)?\b|1000 ?ml|1140|1750|combo|bundle/i;
const CS=/cask strength|a'?bunadh|\b105\b|batch strength|natural strength|full proof|special release|lagavulin.*\b12\b.*20[12]\d|clynelish.*\b12\b.*2022|110 proof|\b(5[4-9]|6\d)(\.\d+)? ?%? ?abv/i;
```

### Sell-out names and indie bottlers

```js
export const F={
 'Springbank 10':/springbank.*\b10\b/i,
  'Springbank 12+':/springbank.*\b(12|15|18|21|25)\b/i,
  Springbank:/springbank/i,
  Longrow:/longrow/i,
  Hazelburn:/hazelburn/i,
  Kilkerran:/kilkerran/i,
  'Kilkerran 12':/kilkerran.*\b12\b/i,
  "Blanton's":/blanton/i,
  "Blanton's Original":/blanton.*original/i,
  'E.H. Taylor':/e\.? ?h\.? ?taylor/i,
  Weller:/weller/i,
  'Eagle Rare':/eagle rare/i,
  'Buffalo Trace':/buffalo trace/i,
  "Michter's 10":/michter.*\b10/i,
  "Michter's":/michter/i,
  Stagg:/\bstagg\b/i,
  'Elijah Craig Barrel':/elijah craig.*barrel/i,
  "Booker's":/booker/i,
  Yamazaki:/yamazaki/i,
  'Yamazaki 12':/yamazaki.*\b12\b/i,
  Hakushu:/hakushu/i,
  Hibiki:/hibiki/i,
  Chichibu:/chichibu|ichiro/i,
  Nikka:/nikka/i,
  Octomore:/octomore/i,
  'Port Charlotte':/port charlotte/i,
  'Ardbeg':/ardbeg/i,
  'Lagavulin':/lagavulin/i,
  "A'bunadh":/bunad?h?\b/i,
  Daftmill:/daftmill/i,
  Ardnamurchan:/ardnamurchan/i,
  Kilchoman:/kilchoman/i,
  Glenallachie:/glenallachie/i,
  'GlenDronach CS':/glendronach.*cask strength/i,
  Redbreast:/redbreast/i,
  'Spot whiskeys':/(green|yellow|red|blue|gold) spot/i,
  Benromach:/benromach/i,
  Ledaig:/ledaig/i,
  'Glen Scotia':/glen scotia/i,
  Foursquare:/foursquare/i,
  Hampden:/hampden/i,
  Macallan:/macallan/i,
 SMWS:/smws|scotch malt whisky society/i,
  Signatory:/signatory/i,
  'Gordon & MacPhail':/gordon (&|and) macphail|\bg&m\b/i,
  Cadenhead:/cadenhead/i,
  'Douglas Laing':/douglas laing|old particular|provenance/i,
  'Hunter Laing':/hunter laing|old malt cask|first editions/i,
  'Duncan Taylor':/duncan taylor/i,
  'Berry Bros':/berry bro/i,
  Adelphi:/adelphi/i,
  'Single Malts of Scotland':/single malts of scotland|elixir/i,
  'North Star':/north star/i,
  'Boutique-y':/boutique-?y/i,
  Blackadder:/blackadder/i,
  'Carn Mor':/carn mor/i,
  "Cooper's Choice":/cooper'?s choice/i,
  'James Eadie':/james eadie/i,
  'Thompson Bros':/thompson bros/i,
  Claxton:/claxton/i,
  'Dram Mor':/dram mor/i,
  'Little Brown Dog':/little brown dog/i,
  'Murray McDavid':/murray mcdavid/i,
  Rattray:/rattray/i,
  Chieftain:/chieftain/i,
  'Decadent Drinks':/decadent d|equinox (&|and) solstice|old orkney|teuchter/i,
  'Single Cask Nation':/single cask nation/i,
  'Living Souls':/living souls/i,
  Moonbroch:/moonbroch/i,
  'Master of Malt':/master of malt/i,
  'Brave New Spirits':/brave new spirits/i,
  'The Agency':/the\s+agency/i,
  Hepburn:/hepburn/i,
  'Port Askaig':/port askaig/i,
  Wemyss:/wemyss/i};
// also: 'Laphroaig Cairdeas':/cairdeas/i, 'Larceny Barrel Proof':/larceny.*barrel proof/i
```

### Brand names for the brand table (alternatives split by `|`)

Macallan; Glenfiddich; Glenlivet; Balvenie; Lagavulin; Laphroaig; Ardbeg; Bowmore; Bruichladdich; Port Charlotte; Octomore; Bunnahabhain; Caol Ila; Kilchoman; Highland Park; Talisker; Springbank; Longrow; Hazelburn; Kilkerran; Glen Scotia; Glendronach; Glenallachie; Glenfarclas; Aberlour; Aberfeldy; Benriach; Benromach; Glenmorangie; Dalmore; Oban; Tomatin; Tobermory; Ledaig; Arran\|Lochranza\|Machrie Moor; Lagg; Jura; Edradour; Deanston; Craigellachie; Mortlach; Glen Moray; Glen Grant; Auchentoshan; Dalwhinnie; Cardhu; Loch Lomond; Glengoyne; Tamdhu; Glenrothes; Old Pulteney; Clynelish; Ardnamurchan; Ardnahoe; Johnnie Walker; Chivas; Ballantine; Dewar; Famous Grouse; Monkey Shoulder; Compass Box; Teacher; Grant's\|Grants; J&B\|J & B; Bell's; Cutty Sark; Signatory; Gordon & Macphail\|Gordon and Macphail\|G&M; SMWS; Duncan Taylor; Cadenhead; Douglas Laing\|Old Particular\|Big Peat; That Boutique; Crown Royal; Canadian Club; Wiser; Forty Creek; Alberta Premium; Lot 40\|Lot No 40\|Lot No. 40; Gibson; Black Velvet; Pike Creek; Gooderham; Shelter Point; Macaloney; Two Brewers; Eau Claire; Bearface; Lohin; Glen Breton; Pendleton; Seagram; Jameson; Bushmills; Redbreast; Tullamore; Teeling; Powers; Green Spot\|Yellow Spot\|Red Spot\|Blue Spot\|Gold Spot; Midleton; Writers\|Writer's Tears; Proper; Dingle; Connemara; Jack Daniel; Jim Beam; Maker's Mark\|Makers Mark; Buffalo Trace; Blanton; Weller; Eagle Rare; E.H. Taylor\|EH Taylor\|E H Taylor; Stagg; Bulleit; Woodford; Knob Creek; Wild Turkey\|Russell's Reserve; Four Roses; Elijah Craig; Evan Williams; Heaven Hill; Old Forester; Michter; Angel's Envy\|Angels Envy; Basil Hayden; Booker's\|Bookers\|Booker; Baker's; Uncle Nearest; High West; WhistlePig\|Whistle Pig; Old Grand; Larceny; Sazerac; 1792; Jefferson; Noah's Mill; Bardstown; Barrell; Westland; Fireball; Yamazaki; Hakushu; Hibiki; Suntory\|Toki; Nikka\|Yoichi\|Miyagikyo; Chichibu\|Ichiro; Mars \|Iwai\|Komagatake; Kavalan; Amrut; Paul John; Bacardi; Captain Morgan; Havana Club; Appleton; Mount Gay; Kraken; Sailor Jerry; Lamb's\|Lambs; El Dorado; Flor De Ca; Plantation\|Planteray; Diplomatico; Zacapa; Foursquare\|Doorly; Hampden; Bumbu; Goslings; Pusser; Tanqueray; Bombay; Beefeater; Hendrick; Gordon's\|Gordons; Empress; Monkey 47; Roku; Botanist; Malfy; Aviation; Plymouth; Sheringham; Bols; Whitley Neill; Citadelle; Drumshanbo; Dillon; Broker; Ungava; Romeo; Bira; Worthy Park

## Sell-out correction, 2026-12-29

- **Bug:** only arrivals seen during the watch counted. A shop that always has a bottle never "receives" one, so it was invisible, while a shop that sells out and restocks counted
  every time. Now stock already there is followed from the first day a store can be watched (day 35, or 15 days after the store's first scrape), sold or not.
- **0%** needs every stay sold; while any was still there when last seen, the last one watched cannot take the line to zero.
- **Chart:** height = half an even axis, half stretched around the levels where that tab's lines end (`crowded`; a fixed power curve squeezed Bottlers, whose lines all end at 50-80%), axis starts just under the lowest line, a notch where a line reaches its last value, "gone in Nd" for 0% lines (`gone` in the file). Named on the chart: the 3 rarest, the 3 most often seen of the rest (4 and 4 on wide screens) and the market average; the others are faint. Every line is in the legend under the chart (the item page's `.chartLegendItem`, not clickable here).
