# Flavoured and spiced spirits: could we hide them?

Written 2026-12-27. **Status: BUILT 2027-01-01 as one list of 419 products in `data/sku_hidden.json` `products` (data branch).**
All counts are from the live data of 2026-12-27.

**Short answer:** yes, it is feasible. A name rule plus a short exceptions list finds nearly all of them. The stats page alone is a small, separate change
and fixes the complaint that started this. Hiding them across the whole site is a bigger job, because about eight places read the listings.

## Owner's decisions, 2027-01-01 (these win over anything below)

- **Hide for everyone (option C), reversibly:** "in a sku hidden sort of way so we can turn them back on later". No switch on the site. Keep scraping them.
- **Which products: a hand-selected list with judgement**, not a sugar limit. Bumbu goes, El Dorado stays. Spiced, flavoured and coconut rum (Malibu) and flavoured whisky go.
- **Cask finishes stay** (maple, honey or liqueur cask with nothing added). Flavoured gin stays (earlier ruling).
- **Sortilège, akvavit and Cloud House: hide everywhere.** An akvavit-cask whisky (`140024`) is a cask finish and stays. Applied 2027-01-01 (81 hides).
- **Shelter Point Flight Pack (`429855`): show it**, so it was un-hidden at all five stores that had it hidden (2027-01-01).
- **Final (later the same day): no toggle, one list.** The clear list is hidden everywhere (site, alerts, stats, rum index, public API, Claude connector) but still scraped and linked. The whole grey list stays visible:
  cutting the sweetened ones "isn't the good faith approach". Don Papa was taken out of the rum price index (`stats_index.js`).
  Every remaining Captain Morgan (14 plain white, dark, gold, deluxe) was added the same day on brand, not additives. Lamb's, Old Monk, Dictador, Tanduay and Bacardi stay.
  The list in `sku_hidden.json` is now the master copy: do not rerun `make_products.mjs`, it would drop hand edits.
  To find new flavoured products, rerun `candidates.mjs` and read its FRESH list; add what fits to `products` by hand.
- **Before that: two lists, then decide toggle or hide** ("clearly bad" and "sort of bad"). Drafts in `audit/flavoured-2027-01-01/` (local): `clear.csv` (405) and `grey.csv` (30),
  rebuilt by `candidates.mjs` then `lists.mjs`, both given a folder holding the live `index.json` and the link / hidden files.
  - Clear: every flavoured bottle below, plus Don Papa (owner), and Garrison HoneyDew, Coconut Cartel and Forty Creek Forager (owner: infused counts as flavoured).
  - Grey, sweetened: Diplomatico Reserva Exclusiva and Ambassador, Zacapa, Zaya, Pyrat (owner has no stake in it), Millonario, Dos Maderas 5+5, Coloma 8, Planteray XO.
  - Grey, flavoured but well regarded: Stiggins' Pineapple, Cut & Dry, Chairman's Spiced, Canerock, Boukman Botanical, Rumbullion, Knob Creek Smoked Maple.
  - Unconfirmed products checked: Bombarda Falconet, Siddiqui Brown, Kohinoor, Embargo, Odd Society Maple and Green River Honey are plain or cask finishes and stay.
    Bayou Pink, Doble 9 Elixir, Tuzemak and Domaci go. Nothing found, so still visible: Taynton Steamwheel, Chic Choc Black, Sao Can, El Pasador Pasion, Cana Mistica, OK Nutcracker, White Apple Rye.
  - Sugar table (thefatrumpirate.com/hydrometer-tests, hobby tests): El Dorado 12 re-tested at 6 g/L in 2024-12 (39 in 2014). Bumbu XO, Diplomatico Reserva Exclusiva and Zacapa 23 all read 19,
    so sugar alone cannot separate the two lists.
- Design point: `sku_hidden.json` works per store, so this needs a list by PRODUCT with the same effect, read at the same places (§B).

## Why

The owner dislikes how much of the rum side of `#/stats` is products they do not consider real rum (Captain Morgan Spiced, Bumbu, Kraken, Malibu).

## What counts

| Product | Hide? | Source |
|---|---|---|
| Spiced, fruit, coconut, coffee, honey etc. rum | Yes | Owner's request |
| Bumbu XO | Yes: "crap", same class as Malibu | Owner, 2026-12-27 |
| Bumbu Original | Yes, assumed: measured at 40 g/L of additives | Our assumption |
| Flavoured whisky (Fireball, Crown Royal Peach, Skrewball) | Yes. Reverses the 2026-10-16 ruling that they stay visible | Owner, 2026-12-27 |
| Flavoured gin | No, stays visible | Owner, 2026-12-20 and 2026-12-27 |
| Rum that is only sweetened (El Dorado, Zacapa, Diplomatico) | No, suggested | Owner has not ruled |
| Aged in a maple, honey or liqueur cask | No, suggested | Owner has not ruled |

**Why not go by sweetness:** titles never state it. The one test table we could reach (thefatrumpirate.com/hydrometer-tests) covers well under half the brands
and infers sugar from an alcohol reading. It lists El Dorado 12 at 39 g/L, El Dorado 15 at 31 and Zacapa 23 at 20, so a sugar limit would also remove well-regarded rums.

## How many there are

| | Flavoured products | Share of its type | In-stock listings | Unconfirmed |
|---|---|---|---|---|
| Rum | 238 | 20% of 1,179 | 2,233 of 8,586 | 14 |
| Whisky | 168 | 2.4% of 6,927 | 1,378 of 33,326 | 5 |
| **Total** | **406** | | **3,611** | 19 |

Rum by kind: 142 spiced, 64 fruit / coffee / other, 27 coconut or Malibu, 5 Bumbu. Every rum title was read by hand. For whisky, only titles with a flavour word,
a known flavoured brand or a flavoured shelf were read, so a whisky that hides its flavouring could still be missing.

Eight products on the whisky side are not whisky at all (canned drinks, fruit spirits, pickle moonshine, cocktail cherries). They belong in `sku_hidden.json` whatever is decided here.

## What it does to the stats page

The rum **price index** is a hand-picked list (`src/utils/stats_index.js`) and has no flagged bottle in it. The junk is in the **Brands map**, which takes every rum.
Shelf spots (one bottle at one store), simulated with the site's own classifier:

| Brand | Now | Without flavoured |
|---|---|---|
| Bacardi | 485 (1st) | 297 (3rd) |
| Captain Morgan | 333 (3rd) | 118 (8th) |
| Bumbu | 149 | gone |
| Kraken | 88 | gone |
| Malibu | 87 | gone |
| Sailor Jerry | 62 | gone |
| Flor de Caña | 304 (4th) | 304 (about level for 1st) |
| Planteray | 385 (2nd) | about 300 (about level for 1st) |

About 23% of the map's rum shelf spots go. Bacardi stays large because its plain white and gold rums are still rum. The whisky map barely changes (about 4%); Crown Royal drops from 1st to about 8th.

Also affected: the rum count in "Bottles in stock" and each store's rum count and price level on the Stores tab.

## How often new ones appear

Measured on the 36 stores tracked before the December launch, February to December 2026:

| | New products | Of all new products of that type | Per month |
|---|---|---|---|
| Rum | 47 | 212 | about 4 |
| Whisky | 26 | 1,564 | about 2.5 |

- Of the 47 rums, 18 were only another size or a "Bundle & Save" duplicate. The other 29 are about 2.5 a month.
- No sign of slowing: 16 of those 29 came in February to July, 13 in August to December.
- Big brands are mostly covered already. Newcomers are mainly small or local labels, and nearly all say "spiced" or name the flavour.
- The roughly 80 stores launched in December are too new to measure, so expect somewhat more.

So it must be automatic, with a quick look every few months.

## The rule

| | Catches | Wrongly flags |
|---|---|---|
| Rum | 233 of 238 | 3: Plantation Belize (cherry liqueur cask), Wayward Drunken Hive x2 (distilled from honey). Also flags 3 unconfirmed ones (Coconut Cartel, Tuzemak, Domaci) |
| Whisky | 168 of 168 | 14: e.g. Bulleit "Orange Label", Milk & Honey (a distillery), Forty Creek Cherrywood |

These are best-case figures: the rules were tuned on the same names they were tested on.

- **Judge the product, not the listing.** Flag a product if any store's title says so. 108 in-stock rum listings have a title that gives nothing away ("Chic Choc Rum").
- **Ignore titles over 110 characters.** They are tasting notes, and "notes of coconut" flagged two plain rums.
- **Skip SMWS names, casks and finishes.** A bare word match would hide 59 ordinary whiskies, including SMWS "Heather Honeycomb Humidors", which the owner has starred.
- **When unsure, leave it visible.** Hiding a good bottle is worse than showing a Fireball.
- **Exceptions file:** a short list by SKU, both ways (always flavoured / never flavoured).
- **Never apply it to gin.**

### Draft patterns (JavaScript)

Rum, flavoured if a title matches `RULE` or `BRAND` and not `NOT`:

```js
const RULE = /\bspi?ced?\b|\bspcied\b|\bspiced?\b|\bflavou?r(?:ed)?\b(?! profile)|\bcoconuts?\b|\bcoco(?:bana)?\b|\bvanilla\b|\bbananas?\b|\bpineapples?\b|\bmango\b|\bpassion\b|\blimon\b|\blime\b|\blychee\b|\bcitrus\b|\bcherry\b|\braspberry\b|\bstrawberry\b|\btangerine\b|\bsatsuma\b|\bwatermelons?\b|\bpeach\b|\bapple\b|\borange\b|\bcoffee\b|\bcappuccino\b|\bmocha\b|\bchoco(?:late?)?\b|\bcacao\b|\bcinnamon\b|\bginger(?:bread)?\b|\bhoney\b|\bmaple rum\b|\bmacadamia\b|\btropical\b|\bbotanical\b|\bchaga\b|\bhemp\b|\bmalibu\b|\bliqueur\b/i;
const BRAND = /\b(?:bumbu|rumbullion|kraken|stroh|private stock|captain mo(?:rgan)? 1671|black tears|gun ?powder (?:&|and) rose|tuzemak|domaci|pimento dram)\b/i;
const NOT = /\b(?:cask|finish|smws|barrels?|curacao|gin|whisk(?:e)?y)\b/i;
```

Whisky, flavoured if a title matches `BRAND`, or matches `WORD` and not `NOT`:

```js
const WORD = /\bspiced\b|\bflavou?r(?:ed)?\b|\binfused\b|\bcoconut\b|\bvanilla\b|\bbanana\b|\bpineapple\b|\bmango\b|\borange\b|\bcherry\b|\bblackberry\b|\bblueberry\b|\bstrawberry\b|\bpeach\b|\bapple\b|\bpecan\b|\bpeanut\b|\bcoffee\b|\bchoco(?:late)?\b|\bcinnamon\b|\bginger\b|\bhoney\b|\bmaple\b|\bcaramel\b|\bcookie dough\b|\broot ?beer\b|\bmint julep\b|\bburnt sugar\b|\bpancakes?\b|\bgrape\b|\bcheesecake\b|\bbarbecue\b/i;
const BRAND = /\bfireball\b|\bskrewball\b|\bsheep ?dog\b|\bhowler\b|\bsortil[eè]ge\b|\bspice ?box\b|\brevel sto(?:ke|vk)\b|\bjack daniel.*\bfire\b|\bwild ?fire whisk|\bsweet sippin\b|\broot out\b|\brock & rye\b|\bmotorhead inferno\b/i;
const NOT = /\bsmws\b|\bcasks?\b|\bfinish(?:ed)?\b|\bbarrel(?:led|s)?\b|\bbrandy\b|\bmacallan\b|\bcompass box\b|\bseaweed\b|\bscallywag\b|\bsingle malt\b|\bsons of van|\bmalted\b|\bsmash\b|\bwood series\b|\bhighland\b(?!er)|\bglen\w+/i;
```

## Options

| | What changes | Size of the job |
|---|---|---|
| **A. Stats page only** | Leave them out of the brand maps and counts | Small: the rule, the exceptions list and the stats build |
| **B. Site filter** | "Show flavoured" switch, off by default | Medium: A plus every place below |
| **C. Hidden for everyone** | As B with no switch | Slightly less than B, but a bottle hidden by mistake cannot be found |
| **D. Stop scraping them** | Gone from the data | Not advised: loses price history and is hard to undo |

**Suggested: do A first.** It fixes the actual complaint, is easy to undo, and tests the rule before anything disappears from search. B can reuse all of it.

### A: where it goes
- The rule sits in one shared module. `classify()` in `src/utils/stats_classify.js` already gets every title of a product and its type.
- The build already has an `odd` flag (minis, gift packs) that keeps items out of the brand maps. A separate `flavoured` flag next to it is clearer than reusing `odd`.
- `live` counts and `storeLevels()` in `tools/build_viz_stats.mjs` need the same check.
- Decide whether brand price lines skip them too. Planteray's line includes Stiggins' Pineapple today, and the page is rebuilt from history, so past values would shift.

### B: what else has to change
- Site: `catalog.js`, `listing_rows.js`, `search_page.js`, `item_page.js` (all in `viz/app`), plus the switch itself. An item page should still open from a direct link.
- Builds: `build_viz_recent.js`, `build_email_event_pack.js`, `build_share_pages.mjs`.
- `build_viz_recent.js` runs before the linker in `run_daily.sh`, so a brand-new listing with a vague title can show in the feed until the next run.
- `sku_hidden.json` is the wrong tool: it works per store, so it would need thousands of entries and constant upkeep.
- Public API and the Claude connector: keep the products and add a `flavoured` field. Bar 532 uses the API, and v1 fields are add-only.
- A starred bottle should always show. Searches of the owner's own lists for spiced, coconut, pineapple, Bumbu, maple and honey found no flavoured bottle; other users were not checked.

## Open questions

Answered 2027-01-01, see the top. Left: the 19 unconfirmed products (`check` in the lists), such as Coconut Cartel, Doble 9 Elixir, Tuzemak, Bayou Pink, Siddiqui Brown,
Garrison Brothers HoneyDew, Green River Honey Finished, Odd Society Maple Rye, Bruinwood White Apple Rye and OK Nutcracker.

## Files
Local only (`audit/` is git-ignored): `audit/flavoured-rum-2026-12-27/` holds `flavoured-rums.csv`, `flavoured-whiskies.csv` and the labelling scripts.
The scripts read data dumps from a temporary folder, so they are a reference, not something to re-run as they stand.
