# Store hunt: decision document (research closed 2026-10-10)

Goal: track every BC/AB liquor store with **verified live online inventory** that we don't track yet.
Four research rounds (2026-10-09 → 10-10) are done. What's left is (a) owner decisions,
(b) implementation, (c) a few rechecks that can't happen before ~2026-10-13, and (d) stores walled
off for scripts, which need a human. No searchable research angle is left open (§6).

## 1. Inclusion rule (owner rulings)
- Verified **in-stock** inventory. Shipping does NOT matter.
- Bar: **≥ ~50 in-stock whisky+rum+gin DISTINCT PRODUCTS** (ruling 2026-10-10). A product's sizes count
  once; minis ≤200 ml, gift/multi packs, liqueurs, RTDs and fee/deposit rows don't count. Interesting
  stock (allocated, indie bottlers, rare/old) or evidence that cool items sold out can justify fewer.
- An "everything available" flag is a weak signal and needs a multi-day diff.
- Scope BC/AB. Big neighbour-province stores (Saskatoon Co-op) are "reference" stores only.

**Raw listing counts are ~1.34× inflated** (37,172 raw → 27,763 strict over 181 stores; by platform:
Barnet 1.32, Shopify 1.25, Woo 1.34, gulp 1.37, Wix 1.44). Calibrated against 11 tracked stores: the
hunt's raw fetch matches the tracker's live count within 0–1%, so the fetch is sound and the
inflation comes from the definition. **Quote only strict counts.** Tool: `audit/store_hunt/strict_count.py`
(+ `strict_report.py`); per-store table in `round4-strict-counts.md` §7. Any count not in that table
(Liquor Lane, Liquor Valet, Platina, Edge, Cheers Didsbury, Calgary Co-op Instacart, Mountain View,
Every Wine, International Liquor) is raw: treat it as ~1.3× high.

## 2. Owner decisions pending
1. **Flavoured whisky** (Crown Royal Apple, Jack Honey, ~32–35% ABV): currently EXCLUDED from strict counts.
   It drops 5–9% of whisky rows per store. Keeping them is one regex (`WHISKY_FLAVOUR_RE` in `strict_count.py`).
2. **The 41–49 distinct band:** 14 stores fell below 50 after the strict recount (round4-strict-counts.md §6):
   Angry Otter Riverside/Vintage/Clearbrook, Sapperton, Government Street (Penticton), Liquor Warehouse Vernon,
   Borden St., Castle, Surrey Central, SIP, Northshore, Berezan S104, Northmount, Buzz Buddy.
3. **Which tiers to implement first** (§3 is ordered cheapest-first within each platform).

## 3. Candidates (strict distinct in-stock W+R+G; top of each list)

Signal: **strong** = quantities change between crawls; **medium** = mix of available and sold-out;
**weak** = everything shows available (needs the §5 diff); **frozen** = 0 quantity changes overnight
(provisional: one overnight window only).

### Alberta
| Store | City | Strict | Signal | Adapter | Note |
|---|---|---|---|---|---|
| Crown Cellars | Calgary | 1,956 | medium | custom Typesense (shared with Platina) | best whisky store found; 207 notable in stock |
| Borderline Bottles | Lloydminster | 1,408 | **weak** | Shopify | all 11,763 products `updated_at` same day: diff first |
| International Liquor | Calgary | raw 756 | **weak** | Shopify | new round 4; Benromach 10, Kilchoman, Cadenhead, Signatory |
| Legacy Liquor (AB) | Calgary | 521 | medium | Shopify | |
| Petris | Lethbridge | 435 | strong (live) | Barnet | |
| South Park | Stony Plain | 381 | medium | Shopify | |
| Hinton Liquor | Hinton | 372 | strong | Woo | |
| Liquor Baron | Airdrie/Cochrane | 344 | medium | Woo | |
| Liquor Ex Outlet | St. Albert | 333 | medium | Shopify | Pappy 12/20, Redbreast 21 |
| Horseman | Airdrie | 332 | medium | Shopify | 61% of listings in stock; updated_at is useless (bulk-stamped) |
| Crestwood | Edmonton | 296 | strong | Woo | Octomore |
| Wow Liquor | Edmonton | 274 | medium | Woo | |
| Abasand | Fort McMurray | 272 | strong | Ecwid (new) | |
| 5 Vines ×5 | Calgary | 161–265 each | strong | Barnet | |
| Parkside | Lethbridge | 259 | medium | Shopify | |
| Liquor Bank | Calgary | 179 | strong | AllValue (new) | Kilkerran 12, Hibiki 21, Ardbeg 25 |
| Royal Canadian | Calgary | 160 | strong | Wix (new) | |
| Every Wine & Spirits | Banff/Canmore | raw 166 | strong | Woo | new round 4; Glenfarclas Family Casks, Benromach 15/21 |
| Platina | Calgary | unmeasured | likely strong | custom Typesense (with Crown) | 3,900 search hits; 133/134 sampled in stock |
| Calgary Co-op (Instacart) | Calgary | raw ~250 whisky | strong | reuse `coop.js` | gin really is ~1 bottle |

Also INCLUDE (AB, Barnet): Liquor On McLeod 157, 1 AM (Bonnyville) 155, City Cellars (Edmonton) 131, Baseline 120.
Also INCLUDE (AB, other): Jimmy's 177, Shop N Save 150, Bin 104 147, Buy Buy ×2 146/130, Mixtale 142, Maco 135,
Downtown 119, Liquorano 212, Cheers Didsbury (Ecwid, raw 122), iLiquor (provisional, 161 raw).
BORDERLINE (AB): New Happy 266 (weak), Liquor Barrel 163 (weak), Liquor Box 138, iOrders ×4 (139–307, zero churn
in a day), StoreRav Liquor 23 (354, zero churn), Edge (raw 73, OOS hidden), Upten, Liquor Union (frozen overnight).
**Sandy Lane is OUT**: 974 raw → 72 strict (18,549 of 20,055 rows are $0.10 bottle-deposit rows).

### BC
| Store | City | Strict | Signal | Adapter | Note |
|---|---|---|---|---|---|
| Edgemont | North Vancouver | 633 | **weak** | Woo | G&M Benromach 40/50, Bowmore 40; all listings "available" |
| John B | Coquitlam | 541 | strong | Barnet | **adapter already written** (`src/stores/johnb.js`, uncommitted); needs a `viz/app/stores.js` entry |
| Central City Bridgeview (CCB) | Surrey | 387 | **frozen** | gulp | 0 of 2,057 qty changed overnight |
| ARC Kelowna (shop 632) | Kelowna | 343 | **frozen** | Barnet | separate from tracked ARC Harvey Ave (644) |
| Greenrock | Nanaimo | 303 | strong | Woo | G&M Speymalt 18, Redbreast 21 |
| Sidney Cold Beer & Wine (Dickens) | Sidney | 298 | provisional | Barnet | |
| Beacon Landing | Sidney | 282 | strong | Barnet | G&M CC, Mortlach 25 |
| TBC Liquor | Lake Country | 269 | strong | Barnet | |
| Value On | Vancouver | 240 | strong | Barnet | |
| ARC Vernon Square / Guisachan | Vernon / Kelowna | 232 / 210 | strong | Barnet | ARC sister shops; each has its own stock |
| West Coast Liquor FR / WB | Vancouver | 229 / 194 | live | gulp | rejection reversed 2026-10-09 |
| Clayton | Surrey | 218 | live | gulp | |
| Mid Island Co-op ×5 | Nanaimo/Parksville | 110–212 | strong | Barnet | |
| Urban / Twisted / Public | Kelowna / Kamloops / Kelowna | 206 / 199 / 181 | strong | Barnet | |
| 10th On Central | Prince George | 202 | live | Barnet | was on the BottleCapps wall list; its Barnet shop works |
| 1933 Liquor Co | Vancouver | 196 | medium | Shopify | indie bottlers (Old Particular, Kilchoman) |
| TAG Liquor | Langley | 191 | medium | Shopify | |
| Nesters / Northgate / The Landing | Whistler / Nanaimo / Nanaimo | 188 / 184 / 183 | strong | Barnet | |
| Burrard / Drinks 4 Less / Fox & Hounds | Vancouver / Burnaby / Aldergrove | 176 / 137 / 161 | live | Barnet | |
| Berezan ×6, MLS ×2, Coal Harbour, Marine Gateway, Artful Dodger | Lower Mainland | 60–183 | 9 live, 4 frozen | gulp | frozen: Coal Harbour, Marine Gateway, Berezan S104/CD |

Also: Berezan Langley South (Barnet shop 47, 234 raw, live), Angry Otter ×6 (Barnet; three fell under 50), Metro
Tsawwassen and Angry Otter Fleetwood (upgraded to INCLUDE, live), King Edward (Port Alberni, Barnet 576), Neighbourhood
Liquor (track its per-store Barnet shops 354/53/366/90/673/518, not the Woo site; their stock views disagree),
Sundance 143 (Shopify). Frozen overnight, so BORDERLINE: Metro West Kelowna 505, Surrey Central 455, Kettle Valley 394,
Castle 407, Metro Brentwood 502.
BORDERLINE (BC, weak or unproven): Mountain View (Woo, all 960 "in stock"), Toby's Commercial Dr (never shows OOS),
Cascadia (68 raw). LightHouse Bay is **HOLD**: `available_for_sale=false` on every row (store sales switch off).

## 4. Implementation notes
- **Cheapest:** Barnet shops are config-only on `src/platforms/barnet_network.js`. Use `sortBy: "name_asc"`
  (the LIMIT/OFFSET tie-swap bug, see CLAUDE.md "ARC page-boundary skip"). Check `available_for_sale`: it
  is the per-store sales switch (LightHouse is off; Petris/ARC are on).
- **Shopify / Woo:** `src/platforms/shopify_collection.js`, `woocommerce_store_api.js`. Filter fee/deposit
  rows (Sandy Lane-style "Bottle Deposit for …", Craft Cellars' tracked `fee` rows).
- **gulp:** extract a shared module from `src/stores/legacyliquor.js` first (same schema, new host +
  storeIds per client; hosts in `audit/store_hunt/platforms_work/`).
- **New adapters:** Crown Cellars + Platina (one Typesense backend), Wix (5 stores), Ecwid (Abasand, Cheers
  Didsbury; the API cluster host comes from `app.ecwid.com/script.js`), AllValue (Liquor Bank), Liquorano.
- **Every new store needs a `viz/app/stores.js` entry**: `isBcStoreLabel` now throws on an unknown label (§7).
- **Data-branch growth:** the CLAUDE.md forecast assumed the INCLUDE set roughly doubles listings. Strict counts
  are ~25% lower, so it's still the right order of magnitude; re-measure after the first wave lands.

## 5. Rechecks due on or after 2026-10-13 (need a multi-day gap)
| What | How | Baseline |
|---|---|---|
| Weak flags: Borderline Bottles, International Liquor, Edgemont, New Happy, Liquor Barrel, Mountain View | `products.json` / Store API diff of availability + inventory | today's raw in `inventory_verify/raw/`, `strict_calib/` |
| gulp frozen: CCB, Coal Harbour, Marine Gateway, Berezan S104/CD | `python3 inventory_verify.py --refetch --only <ids>` then `gulp_freshness.py` | `inventory_verify/gulp_snap/20261010T0935` |
| Barnet frozen: ARC Kelowna 632, Metro W. Kelowna 505, Surrey Central 455, Kettle Valley 394, Castle 407, Metro Brentwood 502, Liquor Union 564, Upten 522, 418, 686, 653, 666 | **daytime** re-crawl to `r2lm/bn_raw_d4/`, diff `on_hand`; keep `available_for_sale` | `r2lm/bn_raw_d3/` (10:00 PT) |
| iLiquor, iOrders ×4, StoreRav 23, Northmount, Team Liquor | rerun r3 pullers, diff | `r3/snap-20261010T1625/` |
| LightHouse Bay; That's The Spirit (pre-launch); Barrel Liquor / Imperial King (password) | refetch | — |
| Platina full count | do it inside the Crown/Platina adapter work (≈7 h at a polite per-page rate otherwise) | `inventory_verify/run4_platina.log` |

## 6. Blocked for scripts (owner: "note as open work, blocked by human")
- **DataDome (BottleCapps) ~13 tenants:** Lennox, Whistler, Alberni, Ucluelet, Last Call, Urban Cellars, Wine Cavern,
  Super Value ×9, Lucky's (Nanaimo), On The Rocks. The `.com` ones (moose, peppers, riverside, kings, danys) are
  AB stores (licence-register match). They need one human captcha solve, or a run from the CI/VPN egress; then
  `r2b/bc_count.py <host> <storeId>` measures each in ~10 requests. King Edward and 10th On Central were measured via Barnet.
- **Cloudflare / WAF 403:** Liquid Harvest, Liquor Gallery, Hammy's, Spirits On Jasper, Liquor Lane, Partytime,
  Kamloops Lansdowne, liquorbarn.com, sololiquor.com, Britannia Wine Merchants.
- **Password-locked:** Liquor Valet, Barrel Liquor, Imperial King (Spruce Grove). Barrel Liquor (Peace River)'s real
  domain is unknown: `barrelliquor.com` is an unrelated California shop.
- **Wine-Searcher:** PerimeterX "Press & Hold" on plain HTTP and headless.

### Angles that are closed (don't redo)
Barnet census (all shop ids 1–2,499 crawled), AB and BC name lists, the BC chains (B Liquor/Eldorado/Tidewaters: licences
but no catalog), media/festival/Reddit sweep, importer/agent lists (agents publish no retailer names; the Liquor Connect
ranking of 2,208 indie-agent SKUs found the AB specialty tier already covered), iOrders tenant enumeration (impossible
without a name list). Searches used this session: ~105 of ~200.

### Still running when the 2026-10-10 session closed
The Yellow Pages BC sweep (`audit/store_hunt/r2_bcrest/yp2.py yp_remaining.txt 2` → `yp_all2.jsonl`, ~733 rows at close,
cities after "Granisle"). **Next session:** if `pgrep -f yp2.py` is empty, dedupe its domains against every `*.md` here,
`r2lm/bn_table.txt`, `bn_loc.tsv` and `inventory_verify/metrics.jsonl`, then probe only the new ones (one Haiku agent;
0 searches). If it died early, rerun it on the cities not yet in the output: yp2 does NOT skip cities already done.
The row count sat at 733 for the last ~20 min before close (yp2 backs off on HTTP 202 blocks), so it may be stalled: check
`r2_bcrest/yp_err2.txt`. Also still alive at close: the importer agent's Liquor Connect pullers
(`r4_imp/pull_stores.py`, `pull_rev.py`); their results are already in `round4-importers-sonnet.md`, so kill them if found.

## 7. Tracker issues found along the way (not fixed)
- **RMWSB coverage gap:** the hunt found 169 in-stock vs 96 tracked; 92 names are absent from the tracker DB, mostly
  scotch. `src/stores/rmwsb.js` scrapes `/liquor-spirits/whiskey/` only, although docs/writing-store-scrapers.md §9
  says "whisky category unioned with scotch". Check its scotch category.
- **Craft Cellars:** 9 `fee` rows are live in the tracker DB.
- **Item chart (FIXED 2026-10-10, commit fa99ba7422):** `isBcStoreLabel` (`viz/app/item_page/item_chart.js`) now reads the
  region from `viz/app/stores.js` and throws on an unknown label; it used to miss liberty, highpointbws, newdistrict,
  marquis and liquorwarehouse, which skewed the "Alberta" median.

## 8. Where everything is (`audit/store_hunt/`, gitignored)
- **`round4-strict-counts.md`**: authoritative counts (§7 is the full per-store table), calibration, hand audit.
- Verdict and evidence files, newest first: `round4-barnet-freshness.md`, `round4-importers-sonnet.md`,
  `round4-bc-remainder.md`, `round4-iorders-importers.md`, `round4-media-winesearcher.md`, `round3-*.md`
  (barnet-sweep, refetch, corroborate, ab-names, bc-names), `round2-inventory-verify.md`, `SUMMARY.md` (round 1).
  Where a later file disagrees with an earlier one, the later one wins.
- Tools: `inventory_verify.py` (12 platforms; Platina fetch now has deadlines + progress), `strict_count.py`,
  `gulp_freshness.py [--snapshot]`, `r2lm/bn_crawl.py` → `bn_analyze.py` (+ `bn_verdicts.py`), `ihb/` and `r4_imp/`
  (Liquor Connect: licensees, stores per SKU, `AgentName` per product), `r2b/` (BottleCapps/iOrders/StoreRav).
  `site_probe.sh` was patched to write to `/tmp`.
- Briefs for future agents: `ROUND2_BRIEF.md`, `RESUME_NOTE.md`, `BRIEF.md` (tracked-store list).

## 9. Operating notes
- Research goes to Haiku agents with an explicit WebSearch budget each (the ~200/session cap is shared). Use Sonnet for
  judgement-heavy work (classification rules, synthesis), and spot-check every agent's numbers against the raw data.
- Agents' background scripts can outlive them: check `pgrep -af "python3"` in `audit/store_hunt` before and after a round.
- Browsers: headless only, own profile, `--remote-debugging-port=0`. Never touch DataDome hosts from the home IP.
