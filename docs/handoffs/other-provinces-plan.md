# Tracking stores outside BC and Alberta: scope and build plan

Scoped with the owner 2026-12-23, expanded 2026-12-24. **Status: research done, nothing built.** Replaces the design and next steps in
[other-provinces-feasibility.md](other-provinces-feasibility.md) and [lcbo-saq-reference-stores.md](lcbo-saq-reference-stores.md).
Store verdicts: [other-provinces-store-list.md](other-provinces-store-list.md). Code-level detail with line numbers:
`audit/province_hunt/code_spec/REPORT.md` (local; its section 7 advice to seed files and guard the emails was rejected by the owner, see 4.8).

**RESUME HERE (2026-12-24).** Nothing is running. Next is stage 2 in section 7, starting with this read, which needs the current `tools/read_source_catalogs.js` pushed to `main`:

1. `gh workflow run source_access.yaml -f read=true -f only=distilleries,mb_liquormarts_spirits,sk_coop,sk_willowpark,ns_liquidassets` (the owner approved this run; results are kept 7 days as
   artifacts `catalogs-direct` and `catalogs-vpn`: download them to `audit/province_hunt/unlocked/`).
2. Read every whisky, rum and gin name. Give each distillery a verdict: the owner wants limited and special releases. Also judge the 24 already opened (`audit/province_hunt/ns_agency_distill/distilleries.tsv`).
3. Settle Co-op's stock flag (`sk_coop-stock.json`) and confirm Liquor Marts. Then do the rest of stage 2.

Working notes and history: `audit/province_hunt/AGENTS.md` (local).

## 1. What we are building

Ordinary tracked stores in nine more provinces and territories, plus a stats tab that compares markets.

- **Government (5 decided):** LCBO (Ontario), SAQ (Quebec), ANBL (New Brunswick), NLC (Newfoundland and Labrador), PEI Liquor.
- **Government (likely 6th):** Liquor Marts (Manitoba). Only its first page has been read. Confirm on a full read.
- **Private (11):** eight in Saskatchewan, two in Nova Scotia, one in Yukon. See the store list.
- **Distillery shops:** open. The owner wants limited and special releases, so they are being read before a verdict.

| Question | Owner's decision |
|---|---|
| Purpose | Compare markets, track prices over time, look up a bottle, and see what to pick up on a trip or tell a friend there to buy |
| Reach | Full stores like any other: search, item pages, recent changes, cheapest price, rarity, alerts, public API |
| Stock | An in-stock flag only. Never quantities or which branch |
| Exclusives | Same rule as today: no other tracked store has it. A bottle at both LCBO and SAQ is exclusive to neither |
| Price | Before tax where the basis is known, otherwise the price shown. Never guess |
| Frequency | Once a day |
| Alerts | Existing alerts include the new stores, and a store launch is never silenced (2026-12-24). The alert system must work with them and be easy to use |
| Launch | Every store at once, government and private, linked first on a staged copy (2026-12-24). The price history lost during the build is accepted |
| Stats | Probably turn "BC vs AB" into a "Markets" tab, settled through prototypes. Indexes and the Brands tab may change too |
| Lotteries | Not tracked. A draw bottle counts as in stock only once it is on general sale |
| Which provinces | Only where we can see the market accurately |

## 2. Settled: alerts treat all stores as one market

"New across the market" keeps meaning that no tracked store has ever listed the bottle, and "cheapest" keeps meaning cheapest anywhere. So a bottle SAQ
already sells won't alert as new when it first reaches BC, and a low LCBO price can hide a BC price drop from "only if cheapest" rules. The owner
accepted both on 2026-12-23. **Don't split alerts by province group.**

## 3. What the research showed (2026-12-23)

**In-stock flag**

| Store | Source of the flag | Evidence |
|---|---|---|
| LCBO | `is_buyable` false = out. `stores_stock` true = in. Otherwise open `lcbo.com/en/storeinventory/?sku=N` | See below |
| SAQ | In stock only when `availability_front` contains "Online" or "In store" | Settled 2026-12-24, see "SAQ release dates" |
| ANBL | Product page, store table or "No quantity available" | 12 of 15 listed bottles in stock. The list has no flag, so ~960 pages a day |
| NLC | `instock` class in the list | Right on 5 of 5, all in stock |
| PEI | Being listed. Product pages show stock by store | 21 of 21 listed bottles in stock. The feasibility file wrongly said PEI shows no stock |

LCBO: `is_buyable` alone is not enough. Of 1,226 buyable bottles, 538 have `stores_stock` true (14 of 14 sampled were in stores) and 688 have it false
(15 of 22 sampled were in no store). So about 688 stock pages a day, roughly 15 minutes at the measured speed. A page saying "Sorry, this product is not
available in stores" is a real zero, and a 404 means the number doesn't exist. Known miss: `251397` says true but is in no store. None of the zeros had
online stock either.

**Tax**

- PEI is settled: its site says prices are all-in, with HST, bottle deposit and a recycling fee
  (https://liquorpei.com/responsibility/environmental-initiatives). Divide by 1.15.
- Remove a deposit only when its amount is documented. For NLC and PEI it isn't, so it stays in the price (cents). The $0.20 assumed for NLC in the
  feasibility file breaks the owner's rule.
- `removeGst` handles 5% only. It needs a rate and a deposit per store.

**Matching and coverage**

- Each index has only 0 to 6 bottles sold in all five provinces, so **compare each province with Alberta on its own matched bottles**, never one
  shared basket.
- The gap varies by category, so a single figure per province hides the story. Before tax, against Alberta's middle price (matched bottles):

| | Ontario | Quebec | New Brunswick | Newfoundland | PEI |
|---|--:|--:|--:|--:|--:|
| Gin | −14% (18) | −14% (13) | −17% (11) | −15% (9) | −16% (5) |
| Rum | −6% (26) | −6% (23) | −3% (21) | −5% (16) | −6% (10) |
| 12 year | −2% (29) | +3% (31) | −1% (29) | +2% (17) | −5% (13) |
| 15/16 year | +5% (21) | +4% (19) | 0% (22) | −1% (6) | +8% (14) |

- PEI's low gin count was mostly our 36-gin index. It lists 49 full-size gins: 19 match exactly, 13 are close or match several, 17 have no close match
  (mostly local). Linking and new indexes will both raise coverage.
- SAQ is the hardest to link: 469 whiskies have nothing close in our catalog, through French or brand-only names and bottles we really don't have.

**Access test, 2026-12-24** (GitHub run 51542027523, direct and VPN)
- Pass on both: LCBO, SAQ, ANBL, NLC (lists, plus LCBO and ANBL stock pages). PEI passes through the VPN only. Private shops that now pass: Willow Park SK, Saskatoon Co-op,
  Scarth Street, Liquid Assets, High Spirits, Water N Wine. Yorkton Liquor needs the VPN.
- Refused on both: NSLC, Harvest, Rockhead, Westside, Happy Hour. Cristall has a bad certificate.
- Liquor Marts passes on both (it refuses us from home). Also pass on both: Bishop's Cellar, Big Bear, Urban Cellars Moose Jaw, Avalon, Four Seasons.
- **Not proven from CI:** Costcan's Blaze feed was never in the test, and the test had no check for Urban Cellars Swift Current's product list. Test both first in stage 2.

**SAQ release dates** (checked on all 1,922 whiskies, rums and gins, 2026-12-23 and -24)
- Never use `in_stock_in_store` or `inStock` alone: they also count bottles sitting in a store that SAQ is not selling. `disponibilite_date_debut` is the sale date, and `availability_front` follows it.
- 64 bottles conflicted on the 23rd. 41 are withdrawn (sale date set to 2070, nearly all American, Blanton's included). The other 23 had the sale date 2026-12-24 and all 23 changed to "In store" that day:
  Springbank 30, Local Barley, Hazelburn 10, Kilkerran 8 CS and 16, Yamazaki 12, Signatory. So rare bottles do reach general sale, 1 to 3 stores each, and a daily read catches them.
- "Available shortly" = not in stock yet. Future sale dates are visible weeks ahead (20 bottles for January 2027). The feed also has a `cost` field: never store it.

**Rare releases** (evidence: `audit/province_hunt/release_check/REPORT.md`)
- **Owner, 2026-12-24: don't track lotteries.** A draw bottle counts as in stock only once it is on general sale (SAQ may sell draw leftovers that way). No calendar reads, no draw alerts.
  So each adapter's stock flag must stay out of stock while a bottle is draw-only.
- SAQ: public lottery calendar, https://www.saq.com/fr/nouveautes/loterie, 9 to 13 a year. The March 2026 draw had Springbank and Kilkerran.
- Liquor Marts: https://www.liquormarts.ca/premium-spirit-release-draw, Manitoba residents only, last seen March 2026 (from a search summary, page not opened).
- LCBO: lists Blanton's, Weller, Stagg and Van Winkle, all shown as not buyable. A lottery existed in 2020; no current page found. NSLC: nothing found.

## 4. Technical design

### 4.1 Government stores: one new adapter file each

Port the lists from `audit/provinces-2026-12-23/scripts/fetch.py`, but **not its LCBO and SAQ stock logic**: section 3 has the settled rules.

| Store (region) | List | In stock when | Before-tax price | Requests a day |
|---|---|---|---|--:|
| LCBO (`on`) | Coveo search, org and token from the homepage, 100 a page | See section 3; ~690 bottles need their stock page | shown ÷ 1.13; deposit ("up to $0.20") stays in until its amount by size is documented | ~710 |
| SAQ (`qc`) | Adobe GraphQL, keys from the page, 100 a page | `availability_front` has "Online" or "In store" | ÷ 1.14975 | ~20 |
| ANBL (`nb`) | HTML list, 0.8 s apart | Product page has store stock | (price in the page's JSON-LD, which excludes the container fee) ÷ 1.15. Check it on several sizes: the fee is known only for 700, 750 and 375 ml | ~960 + list |
| NLC (`nl`) | HTML list, 16 a page, 3 s apart | `instock` class | ÷ 1.15; deposit amount unknown, stays in | ~35 + gin |
| PEI (`pe`) | HTML list, `BIN:` code | Listed | ÷ 1.15; deposit amount unknown, stays in | few |
| Liquor Marts (`mb`) | `/category-type/spirits?...&page=N`, 60 a page | `field--out-of-stock-hidden` class (only in-stock rows seen so far) | As shown: site says tax and deposit are extra | 24 |

- LCBO can repeat an id across pages: dedupe and check against `totalCount`. "Available shortly" at SAQ means out of stock.
- NLC's saved study list has no gin. Collect it.
- Liquor Marts lottery bottles: until we have seen how a sold-out and a draw-only row look, treat its "Premium Spirit Release" items as out of stock.
- The working Liquor Marts reader is `readLiquorMarts` in `tools/read_source_catalogs.js`. Its price block can hold a sale price followed by the saving.
- **Pacing:** the default is one request per 2.5 s per host. LCBO and ANBL must set `hostIntervalMs`, or ANBL alone takes 40 minutes.

### 4.2 Private stores

| Store (region) | Build on | Special handling |
|---|---|---|
| Big Bear (`yt`) | New file, Barnet kiosk feed | 4 pages, `on_hand=false`, cookie `store_id=4`. Read `on_hand`, ignore `out_of_stock`. Codes are real BC/AB codes: use `id:`, with collision splits for 876379 and 751503. **Never request `kiosk/stores`** |
| Bishop's Cellar (`ns`) | `woocommerce_store_api.js`, category 43 | Shown price includes 14% HST and the deposit (proven, see 4.4) |
| Willow Park SK (`sk`) | `shopify_collection.js` | Filter to type Spirits. Codes are real BC/AB codes (325 matched the same product, 0 conflicts): use them. Our home connection gets refused, CI does not |
| Saskatoon Co-op (`sk`) | `shopify_collection.js` | Filter to type SPIRITS; 10,779 rows are hidden deposit fees. 98% shows in stock: prove the flag is real first |
| Urban Cellars Moose Jaw (`sk`) | `woocommerce_store_api.js` | Drop the $99,999 sold-out price, dedupe by id |
| Urban Cellars Swift Current (`sk`) | Copy of `abasand.js` with host and store id as parameters | UPC only on product pages, so key with `u:` and use the UPC for linking |
| Avalon (`sk`) | `woocommerce_store_api.js` | Mixed code formats |
| Yorkton Liquor (`sk`) | `woocommerce_store_api.js` | VPN only |
| Four Seasons (`sk`) | `barnet_network.js`, shop id 573, `sortBy: "name_asc"` | Hides sold-out bottles |
| Costcan (`sk`) | New file, Blaze feed (`X-Store` header) | Saskatoon, Regina and Watrous as one store, lowest price. Read `discount_price`, not the higher price beside it |

Several feeds (SAQ, Big Bear) carry the store's own cost. **Read only the fields we need and never save cost.**

### 4.3 Product keys

- **Government stores and most Saskatchewan shops emit `u:` + 8 hex digits**, built by `makeSyntheticSkuKey` from the fixed store key and the product number.
  Any other form breaks: `LCBO-251397` and even `u:lcbo-251397` are read as BC/AB code `251397`.
- **Settle the recipe before the first saved scrape.** An existing listing keeps its old key, so a later change never reaches it.
- **Why not their codes:** at least 9 LCBO numbers are a different bottle here, PEI's look like real BC/AB codes, and 0 of 63 Saskatchewan code matches were the same product (Willow Park excluded: its codes are ours).
- **Why not UPCs as keys:** 32 LCBO UPCs sit on more than one product, one of them on 15. Use normalised UPCs (strip leading zeros, pad to 12, check digit) as
  **link proposals** instead: about 262 LCBO and 212 SAQ matches with our catalogue. Skip any UPC that covers two products at one store.
  `data/db` doesn't store UPCs, so the staged scrape must write `{store, key, upc[]}` to a local side file, and a small new script turns it into proposals. The saved
  `audit/provinces-2026-12-23/raw/lcbo.jsonl` and `saq.jsonl` already hold them. Swift Current's need its product pages.
- **Platform option needed:** Woo, Barnet, Shopify and Ecwid all turn short codes into BC/AB codes, and nothing switches that off. Add `ownCodes: true` to each.
- All-digit `u:` keys losing their prefix in the recent feed: fixed 2027-01-01.

### 4.4 Tax

Add `toPreTax(price, {rate, deposit})` = (shown − deposit) ÷ (1 + rate) to `src/utils/price.js`, with `removeGst` calling it. Convert only a price just read,
never one carried over from the last scrape. Saskatchewan tax-in is ×1.15, Nova Scotia ×1.14.

**Settled with test carts, 2026-12-24** (first test cart per shop, pages saved in `audit/province_hunt/carts/`):

| Shop | Cart shows | Record |
|---|---|---|
| Avalon, Yorkton, Moose Jaw, Swift Current, Costcan, Four Seasons | 5% GST + 10% liquor tax added on top; deposit extra where listed | Shown price, unchanged |
| Bishop's Cellar | $98.00 shown = $85.79 + 14% HST + $0.20 deposit | (shown − deposit) ÷ 1.14. The deposit is on each product page |

Willow Park SK and Saskatoon Co-op refuse our home connection, so no cart was filled. Co-op's own tags say tax is extra; Willow Park keeps the shown price until proven.

- **SAQ: settled.** Its terms of sale (https://www.saq.com/en/terms-sale) say all prices include taxes. ÷ 1.14975. Quebec's specific alcohol tax stays in.
- **ANBL: re-check right before launch.** CBC reported in spring 2026 that it would switch from tax-in to before-tax price tags in the fall
  (https://www.cbc.ca/news/canada/new-brunswick/stopping-tax-inclusive-price-tags-anbl-9.7216825). No date found, and whether the website follows is unknown. On 2026-12-23 the
  website still looked tax-in: divided by 1.15 its prices sit level with the other four provinces, undivided they would be ~15% above them (inferred). If the site switches after
  launch, every ANBL price drops ~13% at once: stop dividing the same day and add a `RESTATE` row.

Every basis must be settled **before launch**: a later change looks like a real price move in alerts and recent changes, and needs a `RESTATE` or `STEP` row for stats.

### 4.5 When a stock page fails

- Keep that bottle's previous state. A page with neither a stock table nor the known "not available" text is a failure, not a zero.
- If more than about 10% of a store's pages fail, fail the whole category so nothing is saved and the retry runs. (10% is our starting guess.)
- LCBO answers 404 for a number that doesn't exist, but `http.js` throws it as plain text. Add `err.status` there.

### 4.6 Schedule and CI

One extra run a day at **04:25 Pacific through the VPN**, because PEI and Yorkton need it and the tested stores pass both ways. Estimated 35 to 45 minutes.

- `cron_tracker.yaml`: add mode `provinces` and a `PROVINCE_STORES` list. Big runs must exclude those stores.
- **Trap:** the existing exclude list is also what the retry run scrapes. Split it in two, or every province store gets scraped again after each big run.
- `~/spirit-tracker-api/src/tracker_schedule.ts`: add the slot. **Push the workflow before deploying the Worker.**
- `check_store_registry.mjs`: fail when a store outside BC and Alberta is missing from `PROVINCE_STORES`.
- The "stuck" alarm fires after 20 hours guarded, so a once-a-day store trips it on its second bad day in a row. Give these stores 44 hours.
- The automatic retry goes direct, where PEI and Yorkton fail. A failed night costs those two a day. Accept that at first.

### 4.7 Code that assumes two provinces, worst first

| Place | What goes wrong today |
|---|---|
| `viz/app/stores.js` | An unregistered store breaks the item page. Each needs an entry, city and logo |
| `item_chart.js`, `item_page.js` | **Every store outside BC is drawn as Alberta**, with wrong middle prices and no error |
| `build_viz_stats.mjs` | New stores leak into overall prices, "only here", brand maps and sell-outs. Filter to BC and AB until the Markets tab ships |
| `store_set.js` | `region:on` silently means "all stores" |
| `store_set_selector.js`, `stores_page.js`, `settings_page.js` | New stores missing from the pickers, the Stores page and alert rules. Use one shared region list |
| `charts.js`, `style.css` | No colours for new regions |
| API repo `src/mcp/` (being built in another session) | Region filter refuses anything but BC and AB |
| `check_stats.mjs` | Test fails |

Several of these files have uncommitted changes from other sessions: wait for those to land.

**Alerts.** Matching doesn't change (section 2). Add provinces to the rule picker so limiting a rule to "Ontario" is one tap, and put the province in store
names where it isn't obvious, for example "ANBL (New Brunswick)". Rules save a list of stores, so an "Ontario" rule won't pick up a store added later.

### 4.8 The launch

**Never silence alerts for new stores** (owner, 2026-12-24). Launch the way December did: link first, so only bottles that are new to every store alert as new. Rules
that aren't limited to "new across the market" will get every listing, which is accepted. Do not add a guard to the email pack and do not seed `data/db`.

1. With no run active or queued, push `data`: `sku_links.json`, `sku_links_auto.json`, `sku_collisions.json`, `sku_hidden.json`. No store files.
2. Push main: adapters, `stores.js`, logos and the workflow with `PROVINCE_STORES`, **all in one push**. An adapter on `main` without that list gets scraped by the next big run.
3. Deploy the Worker with the new slot, then start the first run by hand.
4. After it: check failed stores, live counts against the stage, new auto-links, Release upload warnings, `validate_sku_collisions.js`. Check flip-flops after 48 hours.

**Before launch, count the new-bottle events** by building the email pack in a throwaway local clone of `data` (the pack compares two commits, and the stage has no git
history): commit A has the links only, commit B adds the staged store files. Read a sample: a bottle we already carry in that list is a missed link. December's
launch had about 1,257 truly new bottles. This one may have more, so check that one very large alert email still renders and sends.

### 4.9 Size and rarity

Expect 5,000 to 8,000 new rows on 63,782. No repo limit is near. Watch the API's whisky lookup (about 3 ms of a 10 ms limit) and the ~10 minute index build.
Bottles also sold elsewhere will look less rare here, which follows from "full stores". Compare rarity tiers before and after on the staged copy.

**American whiskey:** track it with its true stock, but leave it out of market comparisons while provinces aren't buying normally.

## 5. Stats: what to prototype

Use real data, iPhone width first, one chart per tab (`docs/stats-rework-plan.md` §1). Questions the prototypes should answer:

1. How do up to eleven provinces and territories by nine indexes fit on a phone? Candidates: a heat grid, one row per index with a dot per province, or one province at a time.
2. What is the baseline: Alberta, or the middle of all provinces?
3. How do we compare fairly? BC and Alberta are a middle price across dozens of shops, while the others are one government price. BC Liquor alone is the
   like-for-like comparison for BC. Alberta has no equivalent.
4. Which bottles go in the indexes, so that most provinces have at least 3 matches in each?
5. Does the Brands tab need a province choice, and how do one-store provinces sit on the Stores scatter?

Price trends for the new provinces need about two months of data: a new store's changes count only after 60 days.

## 6. Risks and open questions

**Still to settle**
- Which distillery shops to add, once their lists are read. If some qualify, BC and Alberta distilleries (Stillhead, Okanagan Spirits) were left out under the old rule: ask the owner whether to revisit them.
- ANBL's tax basis, which is about to change or just has. See 4.4.

**Risks**
- **Stock flags not proven:** Saskatoon Co-op (98% in stock) and Liquor Marts (sold-out rows never seen).
- **Tax not proven:** ANBL may be switching to before-tax prices (4.4), NLC and PEI deposits have no documented amount, and Willow Park SK is unknown.
- **Linking is the big cost.** SAQ is the hardest: 469 whiskies have nothing close in our catalogue.
- **Fragile sources:** LCBO and SAQ use keys read from their pages, which can change without notice. The adapter must fail loudly.
- **Bourbon policy** can change every province at once. Check it again before building the stats.

## 7. Stages

| # | Stage | Done when |
|---|---|---|
| 1 | Access test | **Done 2026-12-24** for all but the two feeds named in section 3 |
| 2 | Loose ends: full Liquor Marts read (including a sold-out and a draw-only row), Co-op stock check, Costcan and Swift Current from CI, distillery verdicts, Rayzr's re-check (from 2026-12-29), tax at Willow Park SK and ANBL | Every store is a firm yes or no, and each price basis is written down |
| 3 | Fix the `u:` key bug; add `ownCodes` and `toPreTax`. Add a hand-started workflow that runs the tracker on a staged copy through the VPN and saves the files as a download, with no commit | Existing stores scrape exactly as before. The staged workflow returns files for one store |
| 4 | Adapters (on a branch) and a staged scrape. Willow Park, Co-op and Liquor Marts refuse our home connection, so they need the staged workflow | Two clean scrapes 3+ hours apart, stock right on 30 bottles per store, prices checked against the shelf price |
| 5 | Section 4.7 in the site, alerts and API; the new schedule | Item pages, filters and alert rules work for every region. BC and Alberta stats unchanged |
| 6 | Linking on the staged copy; hide off-category items. Run the auto-linker there too and add ignores for its wrong links: otherwise the first live run links every new listing unreviewed | The auto-linker adds nothing new. Misses and bad links both reviewed. Every "exclusive" over $100 spot-checked |
| 7 | Launch (4.8) | The new-bottle events in the 4.8 test pack are really new to every store |
| 8 | Markets tab: prototypes, then build | Owner picks a prototype |

Stage 5 can run beside 4, and stage 8 beside 5 and 6 on the lists already saved. Launch does not wait for stage 8.

**Linking cost, rough:** 8 to 15% of a week, 60 to 100% of one 5-hour window. Scaled from December (~21,000 new listings; ten batches of ~130 pairs cost ~1.5% weekly). Forecast
again once the staged pairs are counted.

The approved tax re-check of eleven BC and Alberta stores (`bsw`, `lime`, `vinearts`, `wineandbeyond`, `vessel`, `francosliquor`, `liberty`, `crestwood`,
`colordevino`, `coop`, `bin104`) should finish before stage 8, because they are part of the baseline.
