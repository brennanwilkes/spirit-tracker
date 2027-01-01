# `#/stats` Sell-outs: a rule in place of the hand-picked list

Written 2027-01-01. **Status: BUILT 2027-01-01 (last section), not committed yet.** How the tab works today: root `CLAUDE.md` §"`#/stats`", the Sell-outs points.

## Owner's decision, 2027-01-01

**"Returns often, sells fast":** rank bottles that come back to several stores and sell out quickly each time. It replaces the hand-picked `SELL_PINS`
(`src/utils/stats_index.js`), which was a stopgap. **Show the bottles the rule picks for each tab before building anything.**

## Limits the owner already set (2026-12-29)

- A line is one product or one collection of editions (Cairdeas), never two bottles under one label.
- About 6-9 lines per tab, the name on each line, an even axis, no legend.
- Only bottles expected to come back. One-off releases never qualify (`SELL_EXCLUDED`, `SELL_DROPPED`).
- Never add, drop or merge a bottle, even in a mockup, without saying so. Keep the rounds few and short.

## Testing the rule

- Today's hand-picked list is the test: a good rule picks most of it.
- Speed alone fails: it picks Glenlivet 12. The old open-slot rule brought in Silverbelly, Little Book Chapter 7, High West Bourye, Indri Dru and Penderyn Rhiannon.
- The stats build log already lists unpicked bottles that would qualify.

## Steps

1. Work out the score on the current history, without touching the page, and compare its picks with today's list per tab.
2. Show the owner the picks, with what was added and lost against today.
3. After approval: build it, run `tools/check_stats.mjs`, and update root `CLAUDE.md`.

## First version (2027-01-01, superseded below)

Per product (`sellProducts`) over its stays (`arrivals`). Quick = gone within 45 days. Known = gone, or watched 45+ days.

- `rate = (quick + 0.48) / (known + 4)`: the share gone quickly, pulled toward a low everyday rate (12-13% market-wide) so a few lucky sales cannot win.
- Gates: quick >= 3, quick sell-outs at 2+ stores, 2+ waves of arrivals at least 21 days apart, rate >= 0.40, $50+, not in `SELL_EXCLUDED` or `SELL_DROPPED`.
- Rank by `rate * log2(1 + quick)`, top 9 per tab. Campbeltown = Springbank, Longrow, Hazelburn, Kilkerran; the other tabs as `tabOf`.
- The 0.40 was chosen by comparing with the owner's list: at 0.30 Woodford Reserve, Indri Dru and High West Bourye get in.
- Picks were close to the same with the data cut at 2026-11-15, 2026-12-10 and 2027-01-01.
- It keeps 28 of the 42 lines drawn that day and adds 10. Product families (Cairdeas, Cooper Series) still need a name pattern, or each edition counts as its own product.

## Second version: no bottle named by hand (2027-01-01)

Owner: wants Octomore, Family Casks, Solist, Loch Gorm, Bruichladdich 18 and Ardbeg 19 in, by a purely dynamic rule that mostly agrees with their picks and can drift with the market.

- Tried and rejected: judging a bottle against others at its price (dear bottles sell out as fast as cheap ones here), and weighting by price (pulls in $1,000+ bottles).
- What works: **Scotch and World take only series**, 3+ editions of one name at one age, because single releases there are mostly one-offs (Harrison Ford, Maury). Campbeltown and bourbon take single bottles too, at rate >= 0.40.
- Series are found from names: a word that 2+ of a brand's products share and that belongs to that brand 70%+ of the time, after dropping common whisky words. It finds Sinteis, Cairdeas, Family Casks, Loch Gorm, Octomore, Ardbeg 19, Solist, Blood Oath, Cooper Series unaided.
- Score: `rate = (sold + 0.8) / (arrivals + 4)`, sold = gone within 90 days; rank by `rate * log2(1 + sold)`; 3+ sold, 2+ stores, 2+ waves, $75+.
- Misses: Bruichladdich 18 (one product, 3 of 6 sold; its "second edition" was an unlisted indie bottler, Rest & Be Thankful), Arran Barley, Canadian Club 40s and SoV.
- Before building: fold accents in brand names (Meikle Toir reads as a series), split Ichiro's Malt & Grain from Chichibu single casks, join Kilkerran Heavily Peated's batches, keep E.H. Taylor Small Batch and Barrel Proof apart.
- Prototype, needs a fresh stage and its paths changed: `audit/sellouts-rule-2027-01-01/` (local).

## As built, 2027-01-01

The second version, with the owner's changes: no Craft tab, Classic at most 6 lines, World 5, the others 9. Numbers and gates are constants in `tools/build_viz_stats.mjs`.

- **Grouping** (`tools/lib/product_series.mjs`): a word several of a brand's products share and other brands hardly use makes a series; a brand's single casks are one collection; otherwise every
  describing word, the age and any number that is not a batch or year must agree. Different ages split. Two unlinked listings of one bottle count as one edition.
- **Bottles without a shared word stay apart:** some Woodford Master's editions. Two Brewers' releases are one line.
- **Bruichladdich 18 stays out:** 3 of 6 arrivals sold. It needs 3+ editions, or single Scotches allowed, and then about eight others still rank above it (Macallan 18, Tomatin 18, BenRiach 12, Arran 10).
- **Ardbeg 19 is third in line for Scotch**; it was drawn on the November and December data.
- "Bourbon cask" in a name no longer makes a whisky American (`AMERICAN` in `stats_classify.js`), and Rest & Be Thankful counts as an independent bottler.
- Checked by running the rule on the history as of 2026-11-15, 2026-12-10 and 2027-01-01: most lines are the same at all three.
