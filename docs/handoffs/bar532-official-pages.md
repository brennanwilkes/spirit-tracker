# Bar 532 "official pages" feed: a link to the maker's page

Written 2026-12-24. **Status: PLANNED, no date (owner 2027-01-01: "something we will do eventually"). Ask before starting. Nothing was changed or sent to Nathan.**
Leave out single casks and yearly releases unless the cask number, strength or year matches ours (4 of the 5 wrong links were single casks).
Companion to `bar532-wrong-products.md` (his first feed). The two can be built separately.

## 1. Summary

Nathan Wilkes publishes the maker's own page for bottles we track, so our product page can link to it:
https://bar532.codexwilkes.com/api/official-pages.json

- **Worth doing.** It is a useful link, cheap to add, and it changes none of our prices, categories, alerts or stats.
- **The matching is exact.** The feed had 915 rows when I read it (his email says 911; it has grown). All 915 match a current product by id, exact name and list. 906 are in stock somewhere.
- **The links are good, not perfect.** I found 5 that point at a different bottling, and about a dozen weak pages (§4).
- **It covers 11% of what we list:** 906 of 7,976 in-stock products. For bottles at 20 or more stores it is 25% (154 of 611). Most product pages would show no link.
- **Unlike the first feed, this one can be automatic.** A wrong row gives one wrong link, not a hidden bottle. It still needs a few guards (§5).

## 2. Decisions for the owner

| # | Question | Recommendation |
|---|----------|----------------|
| 1 | Add the link at all? | **Yes** |
| 2 | Refresh automatically or by hand? | **Automatic, on each scrape**, with the guards in §5 |
| 3 | Where does it show? | One small "Official page" link by the title on the product page, only when there is one. Not in lists, cards or emails |
| 4 | Show his `abv`? | **No, not now.** 413 of 915 are empty, and some disagree with the stores (§4) |
| 5 | Put the links in our public API? | **No.** It is his data, and v1 fields can never be removed |
| 6 | Credit Bar 532? | Owner's call. He did not ask for it |
| 7 | Send him the 5 wrong links and the weak ones? | **Yes**, points in §7. Our build should skip those ids until he fixes them |

## 3. What is in the feed

740 whisky, 133 gin, 42 rum. 847 different pages on 226 sites, 253 makers. No id appears twice, no two rows are the same product of ours, and no row is also in his wrong-products list. Fields: `id`, `list`, `name`, `trackerName`, `url`, `maker`, `abv`, `checked`.

**His two sets of instructions disagree.** Both emails say to match on id plus a similar name. His contract (`docs/BOTTLE-FINDER.md`, private bar532 repo) was changed on 2026-12-24 at 17:06 UTC to say the opposite, for both feeds: match on id only, "never compare a name".

View: use the id, and only log it when the names have nothing in common. Ids do get reused here (we have 109 collision splits), but our display name also changes whenever a store with a better name joins, so a strict name check would drop good links.

## 4. Quality of the links

**How I checked:** opened each page once, then compared our name, every store's name and the strength with the page's address, title and heading. I read the pages behind the suspicious rows, and compared cask numbers where the page gives one. 839 of 847 pages opened and none was missing. The other 8 (10 rows) kept refusing with "too many requests", so they are not confirmed. I did not read every page in full, so a few more mistakes could remain.

### Wrong bottling (5)

| id | Our product | His page |
|----|-------------|----------|
| `131922` | G&M Private Collection Glentauchers 1979, cask **5339**, 57.7% | cask **5335**, 53.6% |
| `129011` | G&M Connoisseurs Choice Linkwood 2002, cask **17603501**, 54.7% | cask **17603505**, 55.2% |
| `143997` | G&M Spirit of Scotland North British 1962, cask **16927**, 42.7% | Private Collection, cask **16926**, 40.1% |
| `103456` | **Adelphi's** Spirit of Yorkshire 2018, cask 3054 | the **distillery's own** single cask 2018 |
| `339981` | Bowmore 40, **2021** release | the **2024** release |

The pattern is single casks and yearly releases: same distillery and year, different cask.

### Right bottle, weak page

| id | Problem |
|----|---------|
| `234821`, `760609` | Tanqueray Sevilla and Rangpur: both now redirect to a general "Flavoured selection" page, which his own rules exclude |
| `480310`, `846516` | G&M Mortlach 15: page is the 2018 bottling at 43%; stores list 46% |
| `312962`, `799408`, `883774` | Malhar, Bertha's Revenge, Caorunn Raspberry: news articles |
| `816747`, `856793`, `089915` | Sheringham Beacon, Six Dogs Pinotage, Paul John PX: botanicals guide, FAQ, review page |
| `069606`, `109791` | Kinross Berry, Drumshanbo: gift-set pages |
| `148665` | Gin L'Arbre: page is the 20 cl bottle, ours is 700 ml |

### Strength

Only 156 of his 502 strengths can be compared with one in a store's name. 7 differ by more than 0.6 points: `131922` (wrong cask, above), `480310` (older bottling, above), `074752` and `217698` (Speyburn 18 and 15: the maker's site says 40%, stores say 46%), `105265`, `421812`, `864077`. Two wrong casks slipped under that test: `129011` differs by only 0.5, and `143997` has no % sign in the store's name. Good for spotting wrong links, not for showing.

## 5. How to build it

1. **Fetch in `run_daily.sh`** with a small `tools/fetch_official_pages.mjs`, after the scrape. It must never fail the run.
2. **Keep the last good copy** as `data/official_pages.json` on the data branch, holding only `{id: url}` (about 68 KB). Write it only when the links change; his `generatedAt` changes on every build, so it must not count. The copy has to be committed because every deploy replaces the whole site.
3. **Guards.** Keep the old copy and print a `WARN` if the file does not load, `version` is not 1, or the row count falls by more than 20%. Drop any row whose address is not `http://` or `https://`, since this puts outside links on our site (2 rows are plain `http` today: `878216`, `165654`).
4. **Skip list** for rows we know are wrong, in our own file, starting with the 5 above.
5. **Stage it** in `pages.yaml`, next to `sku_hidden.json`.
6. **Product page:** load the file as optional and fold its ids with `rules.canonicalSku`, so a link survives when we join two products. If two rows fold into one product with different pages, show neither and log it. Open in a new tab with `rel="noopener noreferrer"`, like the store links.
7. **iPhone first:** the title area is tight, so check it at phone width.

A row that disappears from his file drops our link on the next run, which is what he asks for.

**Watch out:** `viz/app/item_page.js` has uncommitted changes from other work (seen 2026-12-24). Commit that first.

**Size:** small. One new script, two workflow or script lines, one loader and one link.

## 6. Useful to us beyond the link

Products sharing one maker page are often the same bottle, so this is a free check on our own links. After removing pairs whose sizes differ, 22 pairs share a page.

**5 pairs we have not decided:**

| Pair | Note |
|------|------|
| `103104` + `148217` | Bridgeland Innisfail 500 ml: looks like the same bottle |
| `112008` + `696082` | Raasay Quercus Humboldtii: looks like the same bottle |
| `480310` + `846516` | G&M Mortlach 15: looks like the same bottle |
| `101844` + `109541` | Tamnavulin Sherry Cask: `109541` includes BCL's Lunar New Year 2025 pack |
| `105330` + `306137` | Ole Smoky moonshine pickles: hide instead, see below |

**17 pairs we marked "not the same".** Some may be wrong, and a wrong "not the same" is never looked at again. Worth a second look: `127858`/`339156` Siol Dugall, `017403`/`450979` Kings County Peated, `147633`/`153509` Taber Corn, `153507`/`888632` Taber Corn 101, `148712`/`153986` Loch Lomond Triple Oak, `859619`/`859818` Bee Whisperer, `047522`/`624759` Endeavour Origins, `429704`/`795990` Northern Harvest, `285734`/`u:2522582c` Glenmorangie 18 (stores inside `285734` already call it The Infinita). Others look right: case-of-6 rows, minis, or BCL codes with no size.

**Moonshine still showing:** ten Ole Smoky moonshine products are in the feed because they are still visible on our site, although your rule (2026-10-30) hides moonshine: `1057678`, `105330`, `271379`, `306137`, `770906`, `770907`, `770909`, `770910`, `793073`, `793316`. The first handoff mentions the Wine and Beyond ones (§6). Their flavoured whiskies stay.

## 7. Points for a reply to Nathan (not sent)

- Thanks: all 915 rows matched, and we plan to use it.
- Five links are a different bottling: the table in §4.
- Suggest he compares cask number and strength for single casks. That catches four of the five; Bowmore needs the release year.
- The two Tanqueray links now land on a general page, plus the other weak pages in §4.
- Which rule is right, id only (contract) or id plus name (emails)?
- No extra field is needed for now.
