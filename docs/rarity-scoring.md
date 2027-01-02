# Rarity scoring

`tools/build_viz_rarity.mjs` scores every bottle from 0 (everywhere) to 1 and writes `viz/data/rarity.json` (Release `rarity-latest`). It runs once per `run_daily.sh`, after `auto_link_classify.mjs`, so a bottle linked in
this run is scored with its group. Rebuilt 2027-01-01; the scorer before it (five signals plus a confidence number) is in git history of `src/utils/rarity.js`.

`node tools/build_viz_rarity.mjs --explain "eagle rare"` shows the numbers behind a score.

## The formula

`r = few^0.5 * speed^0.5 * (1 - 0.25 * sitting)` (numbers in `RULES`; retuned later on 2027-01-01, see "Bottles that just sit there"). History comes from the same loader and the same shelf stays as `#/stats` (`lib/stats_history.mjs`, `build_viz_stats.mjs::arrivals`).

- **few**: 1 - log(1 + shops) / log(1 + shops tracked), where shops = how many have it on an average day. Each shop counts by its share of its own last 60 readable days, so a shop added last week counts fairly.
- **speed**: how soon stays end. A bottle gone in days counts nearly 1, in a month 0.37, still there after a month 0. A stay counts from the day it was first seen, not from the day the watch began. Twelve average arrivals are mixed in, so a habit weighs more than one lucky sale, and a bottle with no
  evidence is simply average. There is no confidence number.
- **sitting**: share of the last 60 days it could simply be bought: on some shelf for a month or more at its usual price (new stock counts in gradually, 1.75 times the price not at all).
- **Price** matters a little: stock at 1.25 times the bottle's usual price or less counts fully, sliding to 0.6 from 1.75 times on. Usual = the median price it sold out at (3+ sales), else the median asked. A $3,500 bottle at its
  normal price counts fully: rarity = how hard it is to get, not what it costs.
- **Outages**: days a shop could not be read count for nothing. A shop we stopped tracking keeps its past sales, but its empty shelf is not a sell-out.
- "?" shops (doubtful stock) count like any other (owner).
- Sold = off the shelf for 3 days. Bottles that 40+ others joined in appearing and vanishing at one shop in one day are a website glitch and no evidence (Cadenhead Longrow 23, Craft Cellars 2026-07-09).

**Tiers**: rare = the rarest 7.5% (about 650 bottles, from about 0.26), staple = the most common 10%. Rare was about 3% before, and nearly all of it out of stock. Where the line falls: Eagle Rare and EH Taylor are in the rarest 3%, Blanton's Gold 5.3%,
Weller Antique 7%. `border.mjs` in the folder below lists the bottles around any cut.

**`q`** in `rarity.json` = speed x log(1 + arrivals seen), for bottles faster than average. Quiet drops (`lib/hot_pages.mjs`) rank by it; its own formula was removed.

## Owner rulings

- Bottles seen to sell out fast again and again matter most. One seen once and gone at once (Longrow 18, Old Forester Birthday Bourbon) is rare too, below the proven ones.
- Price plays a small part, only against the bottle's own usual price. No "gone too long" decay.
- One score everywhere: site, emails, API, MCP, drop watcher. Until 2027-01-01 the API compared a raw score with limits made for a shrunk one and called 145 more bottles rare.

## Bottles that just sit there (2027-01-01, second pass)

Owner: Aberlour A'bunadh Batch 52 (on BSW's shelf for 100 days) and Boss Hog XI were "rare". 122 of the 655 rare bottles had stood on a shelf for 90+ days. Three causes: one shop with it every day scored nearly the same as no
shop at all; one sell-out in a day (perhaps a listing blip) outweighed months of sitting; and stays already running when the watch began were cut short (28 days read as 4; 6,106 of 10,827 sell-outs).

| | First pass | Now |
|---|---|---|
| Aberlour Batch 52 / Boss Hog XI, percentile | 95 / 95 | 83 / 88 |
| Rare bottles on a shelf for 30+ / 90+ days | 184 / 122 | 82 / 40 |
| Of the 100 most widely stocked, in the 100 most common | 66 | 73 |
| Foresight (AUC, mean of 4 dates): quick sell-outs / going unavailable | 0.627 / 0.745 | 0.630 / 0.761 |
| Quick restocks (151) in the top 100 / 200 / 300 of `q` | 27 / 34 / 41 | 24 / 35 / 46 |

Tried and not enough alone: weighing stays by their length, a steeper shop-count curve. Marking down all stock, overpriced included, pushed Weller and Blanton's Gold out of rare.

## Measured 2027-01-01, first pass (scripts: `audit/rarity-2027-01-01/`, local)

| | Before | Now |
|---|---|---|
| Of the 100 most widely stocked bottles, in the first 100 of "Common" | 14 | 66 |
| Eagle Rare 10 / EH Taylor Small Batch, percentile | 74 / 70 | 95 / 95 |
| Quick restocks since 2026-11-10 (167) in the top 100 / 200 / 300 | 9 / 15 / 19 | `q`: 33 / 41 / 50 |
| The quiet-drop formula it replaced | 35 / 38 / 40 | |

- Foresight did not improve: at four cut-off dates, `r` predicts later quick sell-outs slightly better at three and bottles going unavailable slightly worse at three. The gain is a sensible order.
- Tried and dropped: borrowing evidence from the brand or series (no reliable gain).
- `#/stats` keeps its own rules for picking lines: it needs series of editions, tabs and 90-day curves. The measurements underneath are shared.

## Check ~2027-01-15

The 79 launch shops give no sell-out evidence in their first 15 days. Once they do, look at both ends of the list again, and at how many bottles are rare.

## Styling

Tokens in `viz/style.css` (`--rarity-staple-*`, `--rarity-rare-*`), mirrored in the email repo. Packs carry the score and the two limits; the renderer styles. **Email gotcha:** Gmail's dark mode inverts solid colours but never
gradients, so no opaque colour may sit in a card gradient. The rare star fade is baked into `viz/email-assets/rare-stars-fade.svg`, so the Pages deploy must ship it before the email worker.
