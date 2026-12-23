# Dusty store hunt (stores like John B)

Goal: find stores we do NOT track whose shelves hold old, discontinued or rare bottles.

**Scope (owner, 2026-12-22):**
- Untracked stores only. Tracked stores are benchmarks, never results.
- Trackable stores only: a live catalog we can scrape. No "worth a call or visit" stores.
- **Bar (owner, 2026-12-22): one dusty or allocated bottle in a live catalog is enough, whatever the store's size.** Kilkerran
  or Blanton's alone qualifies. Imperial King is the only store held back over whether its site is real.
- Every store reported to the owner comes with a URL where they can view its catalog.

## Current position (2026-12-22, round 6 IN PROGRESS: see the Round 6 log)

**2026-12-23: Aligra (West Edmonton Mall) is out: its rare list has not been touched since 2024-11-08. No golden store yet; keep searching.**

**RESUME HERE (2026-12-23 08:05). Owner rulings: ONLINE PROOF ONLY, never suggest phoning or visiting; add-to-cart tests are allowed (WooCommerce `?add-to-cart=<id>`,
Shopify `/cart/<variant>:1`); set a timer when blocked; use subagents for page reading (owner, 2026-12-23).** Everything on the 07:05 plan is done: Aligra dropped (list frozen
2024-11-08), International Liquor abandoned, second stock lists found for LCH Group only, importers' stockist pages read, hidden shops searched (round 7 log). Open now:
1. **Country Garden, Camrose (see its section below): golden shelf, no list we can read yet.** Pointy archive timer `r6/cg/wb_pointy.txt`, wholesale lookup `r6/cg/lc0.json`, `lc1.json`. Run `r6/tracked.py` on every new name.
2. Shopify shops that answered 429: `r6/hl/wg.log` (Wiseguys "Whisky Library", Liquor Lodge, Buzz Buddy, Cascadia, My Liquor).
3. Older Reddit posts, once the Arctic Shift archive answers (still 500 at 08:00): `rd/wait.sh`, `rd/q.py`.
4. Nine GoDaddy-hosted shops: `r6/gd/log.txt`, low odds.
5. Second reads to prove stock moves: Liquor Lane, Highlands, Ucluelet (`low/snap-1223/`), All-Star, Econo, from about 2026-12-30.

**The hunt is NOT finished (owner, 2026-12-22).** The 21 stores below are welcome, but none has a truly unique dusty or rare bottle, which was the
goal. Keep searching after the compact, with subagents and new or combined approaches. **No scrapers yet**, for any store.

**Gem test (objective bar for round 6).** A store passes only if a live catalog shows, in stock, at least one old or rare bottle that no tracked store
has EVER carried, confirmed by name (a code can differ for the same bottle). Script: `audit/dusty-2026-12-22/r6/unique.js`. Live bottles at $90+ that no other tracked store ever had:

| Yardstick (tracked) | Unique | Candidate | Unique |
|---|---|---|---|
| KWM | 130 | Cork & Barrel | 8 (Bunnahabhain 25, Blair Athol 23, Bladnoch Adela 15, Fettercairn 13 ...) |
| Liberty | 94 (GlenDronach 1972, Dallas Dhu 25) | Cask & Barrel | 3 (Pittyvaich 30, Port Askaig 8, Hartfield single cask) |
| Sierra Springs | 78 (Invergordon 1972, Braeval 2000) | Costless, Drinks 4 Less Cloverdale | 2 each |
| John B | 61 (Aberfeldy 28, Caol Ila 30, OMC Bladnoch 21) | Sherbrooke, Broadway | 1 each; Berezan, Outpost, Big Ridge 0 |

The 12 non-Barnet stores on the add list are not scored yet (no codes in most of the saved files).

**Round 6 plan, cheapest first:**
1. **Run the gem test over every saved catalog** (~200 Barnet crawls, the October Shopify / Woo / gulp files), not only the add list. Free, no requests. Everything so far scored
   by keywords, which reward current bottles.
2. **Dusty index without names:** product ids and `created_at` are chronological, so rank in-stock $80+ bottles by oldest listing + quantity unchanged since October + code
   missing from the current Alberta / BC lists. The feed itself must be live (its beer moves).
3. **Old licence x low traffic:** long-held licences in small or resort towns (AGLC list, `lcrb_all.csv`), joined to the known domains, then the gem test on whatever is readable.
4. **Product markup at web scale:** Common Crawl / Web Data Commons schema.org Product rows priced in CAD whose names match old bottlings, whatever the domain. Check
   `audit/dusty-2026-12-22/cc/` first for what round 5 already queried.
5. **Sellers of old stock by design:** Alberta and BC shops that buy private collections, hold liquor auctions or run a cellar / vintage list.
6. **Whiskybase "bottled for" and importers' stockist pages** for Alberta / BC names we do not know.
7. Second read of the add-list stores marked "one read only", and the four sites that timed out or answered 429.

Steps 1-3 and 7 inline; 4-6 suit one bounded agent each. Read the usage meters first. Do not repeat anything under "Ruled out".

**Target (owner):** dusties, allocated or rare bottles, store picks, cask-strength independent bottlings. Benchmarks: Liberty,
Sierra Springs, John B.

**Add list (26: these plus All-Star Liquor, Airdrie, in the round 6 log; on 2026-12-23 Aligra went out, Ucluelet, Liquor Lane and Highlands came in), all untracked with a readable catalog.** Round 5 added the first eight:

| Store | Catalog | Qualifying bottles (2026-12-22) | Stock proven to move? |
|---|---|---|---|
| **Sherbrooke Liquor, Edmonton AB** (tracked until 2026-12-18) | https://barnetnetwork.com/shop/714-353/products (original) and https://barnetnetwork.com/shop/753-364/products (Ottewell, 9271 50 St, licence 782505) | Bowmore 21 Sherry Oak $733, MoM Teaspoon 36 $346, MoM Heavily Peated 22 $287, OMC Blair Athol 16 / Auchroisk / Glen Spey 14, Hepburn's Macduff 15, SCN Glen Garioch 12, Alberta Premium 25; ~520-550 spirit rows per shop incl. liqueur and tequila | Very likely: newest product ids are within ~100 of the platform's newest; 753 grew 1,598 -> 2,166 rows since October. No real quantity change seen yet: every read so far was the same evening, and the only differences were filler 100s |
| Liquor On The Rocks, Grande Prairie AB | https://liquorontherocks.ca/shop/hard-to-find-bottles | Bowmore 25 $561, Glenfiddich 23, Glenlivet 21 Archive $340, Lagavulin 11 Offerman, Redbreast 12 CS, Appleton 21, JD Sinatra Select | One read only |
| Cellar Door, Canmore AB | https://shop.cellardoorwine.ca/spirits/scotch/ | Signatory Craigellachie 17 / Inchgower 14 / Caol Ila 2012, Cadenhead Glen Garioch 10, North Star, Kilkerran 12, Longrow, Rum Nation Panama 21 (29 W/R/G in all) | One read only |
| King Liquor, Fort Saskatchewan AB | https://fortsaska.kingliquor.ca/shop/ | Canadian Club Invitational 15 Sherry $95 (3), Aberfeldy 21 (1), Matusalem 18, El Dorado 21; 288 W/R/G, 95 at 1-2 left | One read only; real counts |
| King Liquor, Blackfalds AB | https://blackfalds.kingliquor.ca/shop/ | Bowmore 18 (1), Jefferson's Reserve, Forty Creek Foxheart; 107 W/R/G | One read only; real counts |
| GP Liquor Warehouse, Grande Prairie AB | https://gp-liquor-warehouse.buzzbasket.ca/ | Craigellachie 17 $140, Aberfeldy 21 $150, Antigua Solera 21, Scallywag Alberta Edition | One read only |
| Mixed Culture Beer Shop, Canmore AB | https://mixedculturebeershop.com/products/ | Blanton's $99, Kilkerran 12 $96 | One read only |
| Klassy Liquor, Edmonton AB | https://klassyliquor.ca/shop/ | Signatory Vintage $665 (2), Archives single malt $226 (3), 1979 Armagnac; vague titles | Products added 2026-12; real counts on most rows |
| Cork & Barrel, Oak Bay BC | https://barnetnetwork.com/shop/774-378/products | Highland Park 25, Bunnahabhain 25, Blair Athol 23, Speymalt Macallan, CC 41 | Yes (1,948 / 2,500) |
| Cask & Barrel, West Kelowna BC | https://barnetnetwork.com/shop/779-383/products | Glenfarclas 30, Pittyvaich 30, Redbreast 27 / 21, Knob Creek 18, Deanston 23 OMC | Yes (189 real quantity changes in 3.6 h, filler 100s excluded) |
| CSN Wine, Calgary AB | https://www.csnwine.com/product-category/spirit/scotch/ | Tullibardine 25, OMC Auchentoshan 21, Sovereign North British 21, Shinobu 15 | Yes (1,527 / 1,839) |
| Metro Vino, Calgary AB | https://shop.metrovino.com/product-theme/spirits-liqueur/whisky/ | Cadenhead Bowmore 10 / Craigellachie 18 / Inchgower 14, James Eadie Inchgower 12, Signatory Mortlach, Kilkerran 12, Longrow | One crawl only |
| Berezan Langley South, Langley BC | https://barnetnetwork.com/shop/47/products | BenRiach 1998 Tawny Port $357 (4), Benromach 21 $301 (6), Macallan Rare Cask, Macallan 18 | Yes (1,938 / 2,083) |
| Drinks 4 Less Cloverdale, Surrey BC | https://barnetnetwork.com/shop/764-372/products | OMC Orkney 14 and Croftengea 14, Hepburn's Miltonduff 8, Balmenach 14 | Yes |
| Costless Liquor, Prince George BC | https://barnetnetwork.com/shop/776-379/products | Balvenie 25, BenRiach 22 peated, Kincardine 7 | Yes (226 real changes in 3.6 h, filler 100s excluded) |
| Broadway Int'l, Vancouver BC | https://barnetnetwork.com/shop/739-360/products | Yamazaki 12 $360 (12), Michel Couvreur Overaged | Yes |
| Outpost Wine, Fort McMurray AB | https://shop.outpostwine.ca/products | Kilkerran 12 (1), Balvenie 21 (1), Bowmore 18 | Yes (161 / 203) |
| Big Ridge Liquor, Surrey BC | https://barnetnetwork.com/shop/756-367/products | Glenlivet 21 Archive $430 (1; code delisted in AB), Glenfarclas 15 | Yes (705 / 2,857) |
| Cougar Ridge, Calgary AB | https://www.cougarridgeliquor.com/ | Blanton's Original $105 | Probably (in-stock whisky 111 -> 55) |
| The Wine Shop / J. Webb, Calgary AB | https://thewineshopyyc.cornervine.com/home/wine/listwines/?available_only=1&search=1&product_category_id=36 | Kilkerran 12, Longrow | One crawl only |
| Jimmy's, Grande Prairie AB | https://www.jimmysliquor.ca/product-page/canadian-club-41-years-old | Canadian Club 41 $250; nothing else old | Weak: a few edits since October, no quantities (Wix) |
| **Ucluelet Liquor Store, Ucluelet BC** (added 2026-12-23, round 7) | https://uclueletliquorstore.ca/shop/spirits/ (all rows in `/lch-assets/data.js`: `window.CATALOG=[[slug,name,size,type,origin,isBC,style,price,?,low,sku,img,dept]]`) | **Caperdonich 25 $444.55** (code 98506, closed distillery; page https://uclueletliquorstore.ca/product/caperdonich-speyside-single-malt-scotch-whiskey-750-ml/), Bowmore 15 Sherry Oak, Karukera Reserve Speciale, Burrowing Owl 2010-2011 wines; 158 W/R/G | File rebuilt daily (2026-12-23 11:50 GMT), page says "Price and stock updated December 23, 2026". One read |
| **Liquor Lane, Canmore AB** (AGLC 785366; added 2026-12-23, round 7) | https://liquorlane.ca/shop/ (WooCommerce Store API open; answered 403 in October) | Blanton's Gold $360, Blanton's Special $255, Blanton's $119, Weller Antique 107 $250, E.H. Taylor Single Barrel $200, Angel's Envy 10 Cask $235, Eagle Rare $150, Aberfeldy 21 $140; 297 W/R/G in stock | Products edited 2026-12-22 and 38 low-stock counts; one read only |
| **Highlands Liquor, Edmonton AB** (added 2026-12-23, round 7) | https://highlands-liquor.shoplightspeed.com/spirits/ (Lightspeed: add `?format=json&limit=100` to any category page; one product's `?format=json` gives `stock.level`, EAN and code). A second, larger shop of the same store: https://store145122535.company.site/ (Ecwid, 1,972 addresses, no Kilkerran) | Kilkerran 12 $83 (3 left), Brave New Spirits Craigellachie 14 $170 (2), Michter's Sour Mash $88.50 (4); about 45 W/R/G | Real counts; one read only. October: host dead, own shop empty |
| Econo Liquor, Edmonton AB (two branches, separate catalogs; added 2026-12-22, round 6) | https://north.econoliquorshop.com/ and https://west.econoliquorshop.com/ (WooCommerce Store API open) | North: Bowmore 25 $595, Bowmore 15, Angel's Envy 10 Cask. West: Canadian Club 42 $350, McClelland's Islay (discontinued), Bruichladdich Classic Laddie. ~415 whisky / rum / gin each | **Doubtful**: both catalogs were imported in October 2026 and nothing was edited after 2026-10-28; everything shows "in stock". Re-read before onboarding |

**On hold:** Imperial King (below). **Weak maybe:** Metrotown (Barnet 778): Glenlivet 21 with a delisted code, Masahiro 12.
**JAK's may be coming back:** certificates for `jaks-sveltekit` staging hosts on gulp.tech were issued 2026-07-22 and 2026-08-29,
so a new JAK's shop appears to be in development. Separately, `jaksbeerwinespirits.ca` (registered 2016, changed 2026-07-16) points at the
Shopify shop `pacific-liquor`, which answers "Store unavailable"; nothing shows whether JAK's owns it. On 2026-12-22 `shop.jaks.com` was still dead. Re-check that public address
monthly; leave the staging and admin hosts alone.

## Round 6 log (2026-12-22 / 23): what was tried, so it is not repeated

**Position after the 2026-12-22 night session: no golden store yet.** Next in this order: (a) the `.ca` part of the URL scan once Common Crawl unblocks this IP (test ONE request to
`data.commoncrawl.org` first; blocked 2026-12-22 ~22:20 PT, answering again (206) at 22:39 PT, so the block is short: START HERE, one file at a time), then older crawls, sold-out pages included; (b) archived stockist pages of other rare-cask importers; (c) unread Shopify shops one request at a time;
(d) score everything newly read with `r6/fp.js` / `fp_nb.py`. Items 2 and 3 below are DONE (nothing new).

**Owner rulings (2026-12-22, latest).** The hunt ends only on a "really awesome" dusty in a live catalog. A store that has carried Springbank-type bottles, even if they are
sold out now, is a win for the add list. When a source blocks us, set a timer and come back. Do not stop.

**Resume here (2026-12-22 late).** Owner: "throw the kitchen sink at this", as many tokens as needed, log failed approaches, no scrapers. Running or next:
1. **Web-scale URL scan (the owner's bottle-first idea, done without a search engine).** Common Crawl's columnar URL index lists the address of every page crawled:
   `https://data.commoncrawl.org/crawl-data/<CRAWL>/cc-index-table.paths.gz` -> the 300 `subset=warc` parquet files (~670 MB each; read only the host and path columns with
   duckdb over HTTPS, 4-6 at a time). Keep every host whose product URLs contain (a) brands only Western Canadian shops list (danfields, century-reserve, alberta-springs,
   lambs-palm-breeze, royal-reserve, wisers-special-blend, gibsons-finest, silk-tassel, old-style-pilsner, kokanee) or (b) old and independent bottlings (clan-denny, old-malt-cask,
   hepburns-choice, duncan-taylor, coopers-choice, connoisseurs-choice, signatory, caperdonich, littlemill, rosebank, port-ellen, brora). Subtract known hosts, then open what is left once each.
   Sold-out and old pages count: the store matters, not the bottle. Start with CC-MAIN-2026-51, then 47, 43, 34. Put scripts and results in `audit/dusty-2026-12-22/r6/ccx/`.
2. Archived copy of Rare Drams' "Rare Retailers Canada" page (`raredrams.ca/?page_id=6049`) on the Wayback Machine: names of BC / AB shops that buy rare casks.
3. The Canadian-only dusties search agent (Danfield's 21, Century Reserve 21, Wiser's Red Letter ...) had not reported yet.
4. Shopify shops unread because of 429: peakspirits.ca, glacierliquor.ca, whiskymarketplace.ca, 24kliquor.ca. One request each, hours apart.
5. Daytime re-read of Sherbrooke (`r6/shb_read.py`).

**Yardstick (owner, 2026-12-22):** the best dusty shelves found so far are Sierra Springs (mostly sold through by now), Liberty and John B; Tudor and CLB are "semi"
(owner suspects some CLB listings are not real stock: separate issue). Old stock still on a shelf counts, not specialist range: KWM tops the gem test but is not a dusty store.

| Approach | Result | Repeat? |
|---|---|---|
| Gem test over every saved Barnet crawl (203 shops, `r6/gem_all.js`) | Live feeds: only the add-list shops. The big scores are all dead feeds: Firefly 31, ARC Kelowna 632 28, Caddy Bay 9, Tumbleweeds 7 | No, until new shops appear |
| Name-based gem test over every saved Shopify / Woo / gulp / iOrders catalog (177 stores) | Best untracked: International Liquor, Calgary (61 never-seen bottles: G&M Convalmore, Glen Mhor, Dallas Dhu, Glenburgie). Its Shopify shop is gone (domain parked, new site is a brochure). Coal Harbour (404) and Edgemont (feed frozen since 2024-12) still dead on 2026-12-22 | Re-check International monthly: best gem profile of any untracked store |
| **Every host name on the web containing a liquor word** (Common Crawl host graph, 229 M hosts, `r6/graph/`): 2,202 unseen `.ca` domains, 1,079 fingerprinted; 427 `.com`-type domains matching a BC / AB licence name or town | Only mainstream or brochure sites: All-Star Liquor Airdrie (Woo, open), My Liquor, Signature Liquor, Kamloops Liquor, Tofield Spirits, Alberta Liquors ($0 prices), Peak Spirits Sun Peaks (Shopify, 429, unread) | No. A dusty shop's name does not have to contain "liquor" |
| Shopify `meta.json` (gives city and province) on 611 liquor-named `myshopify.com` shops | 429 after ~65 requests | Only a few an hour |
| **Reverse IP lookup** of the Barnet server (`api.hackertarget.com/reverseiplookup`, 128 hosts, `r6/bnhost.py`) | Every liquor host was already known by shop id: Barnet is fully covered | Quarterly |
| All 3,988 `.ca` hosts named shop. / store. / order. ... resolved, matched to platform servers (`r6/graph/dnsa.py`) | No unknown liquor shop | No |
| Certificate-log gulp hosts re-read (131) | All 28 projects already judged | No |
| Web search for 22 delisted single casks sold into Alberta that no tracked store carried (owner idea) | Only UK / US / Australian shops and Platina (= Crown Cellars) | Not by web search: it ranks foreign giants first |
| Web search for Canada-only bottlings, tracked stores blocked | Query style works (only local shops come back) but every shop was known. New names, unproven: 24K Liquor (Lethbridge, Shopify, generic), Loco Liquor (Red Deer) | No |
| Web search for shops selling old stock by design, resort shops, importer stockist pages | No store. Beck Auctions, Edmonton runs liquor estate auctions (not a store). `raredrams.ca/?page_id=6049` "Rare Retailers Canada" is gone (404) | Archived copy only |
| **International Liquor, Calgary: hidden shop address found** (Wayback page source -> `Shopify.shop`): `https://stswaq-0g.myshopify.com/products.json` answers, 1,686 products | Best gem list of any untracked store: Glenburgie 1967, Glen Grant 1962, G&M Pulteney 1982 and Glentauchers 1979, Laphroaig 27, Benromach 40, Glenfarclas 40. **But frozen:** 2026-10-16 -> 2026-12-22, 1,069 products compared, 1 stock change (Canadian Club 45 sold, before 11-06) and 0 price changes; no product added since 2026-05; product pages return a 114-byte stub, public domain parked. Alberta wholesale records list the store on 14 of 115 single bottles checked (incl. Glenfarclas 40) and 0 of 12 "case of 6" rows, so case rows look like special orders. `updated_at` is today's date on every read: NOT a sign of life | Compare stock monthly (`r6/intl/`). A phone call settles it: 403-457-2907 (number from the archived site) |
| **Whole-web URL scan** (Common Crawl URL index, `r6/ccx/scan.py`, ~2 s a file) | Works, but 6 files at a time got this IP blocked (403) after 54 of 300 files. Those 54 hold no unknown BC / AB shop. Files are sorted by reversed host, so all `.ca` pages sit in a few files: `.ca` had NOT been covered yet | YES, first thing once the block lifts: find the `.ca` files from the parquet footers (min / max `url_surtkey`), ONE at a time with pauses, then repeat over older crawls |
| Archived importer list (Rare Drams "Rare Retailers", 2022 copy) | All tracked or known except Prestige Liquor (14211 23 Ave NW, Edmonton) and TapHouse Liquor (West Vancouver): no site found at 8 guessed addresses | No. Other importers' archived lists: worth a try |
| Web search for Canada-only discontinued bottles (Danfield's 21, Wiser's Red Letter ...) | US shops only (Woodencork, Del Mesa, Bernier's, Muckey's ...; locations not confirmed, sites walled). Cranbrook Liquor Store (Wix) and Loco Liquor (Red Deer) are new names, catalogs unread | No |
| **Reference-store fingerprint** (`r6/fp.js`, `r6/fp_nb.py`): 807 bottles ($60+) ever listed at Sierra Springs, Liberty, John B or Tudor and at 3 tracked stores or fewer, matched to every saved catalog | John B 125, Sierra Springs 110, then a cliff: Firefly 12 (dead feed), one Angry Otter 8, ARC Kelowna 7. No untracked store whose catalog we have read has the profile, so the golden store must be one we have NOT read. The name version is noisy (Blue Label, Lagavulin 16 leak in) | Run it on every newly read catalog: best single "is this a dusty store" score |
| New names opened one by one | **All-Star Liquor, Airdrie AB: add-list store 22** (https://all-starliquor.com/shop/, WooCommerce Store API `/wp-json/wc/store/v1/products`, 880 products, 587 in stock, 85 whisky / rum / gin in stock under those categories plus uncategorised bottles). Isle of Fionia Cask 1 organic 2009 ($435), Amrut Bagheera, Alberta Premium Cask Strength Batch 5, Aberfeldy 21, Royal Salute 21. Read once, stock movement not confirmed; its best bottles have no category, so an adapter must not filter by category. Not golden: Cranbrook Liquor Store (Wix brochure, no products), Loco Liquor (no product links), The Bottle Stop (beer and coolers only), Taynton Bay (404) | Re-read All-Star in a week; others no |
| Cornervine shops from the host graph | `crowfoot.cornervine.com` and `metrovino.cornervine.com` exist but answer 403; The Bottle Stop is beer; Jones is Winnipeg | Re-check `crowfoot` monthly: Crowfoot / Aspen carries ~110 indie SKUs |
| **`.ca` pages of the newest crawl** (CC-MAIN-2026-51 parts 83, 103, 156, 204; `r6/ccx/census.py` + `brands.py` rank every `.ca` host by distinct spirit brands in its URLs) | Whole `.ca` range covered: no BC / AB liquor shop we do not already know. MCS Liquors (70 mainstream items), Liquor House Regina, Costcan SK are the only new names | No for this crawl; older crawls run from `r6/ccx/deep.py` |
| **`.com` files of the same crawl** (134 files, one at a time, no block) | 832 unknown non-European shops with Canada-only or old bottlings: all US / UK / Asian | No |
| `whiskymarketplace.ca` (price comparison, 1,199 pages in Common Crawl, read from the archive because the live site has a bot check) | Its merchants are UK shops (The Whisky Exchange, The Whisky Barrel), prices converted to CAD | No |
| Archived page lists of the blocked shops (Wayback CDX, `r6/blk/`) | Toby's (6,726 URLs), Wine Cavern (9,195), Super Value (4,311), Riverside, Last Call, Peppers (US): mainstream, no dusties. Lucky's Nanaimo: Duncan Taylor "The Politician" | No, except the hosts that timed out |
| **2009-2012 Rare Drams stockist lists** (Wayback: `raredrams.ca/where-to-buy-rare-drams/`, `.../where-to-buy-rare-drams-in-alberta/`) | Best predictor yet: names John B, Liberty, Legacy, Strath, Vintage Spirits (Hotel Rialto), KWM, Keg n Cork, deVine, Sherbrooke. Every other name checked: no website (Village Green = Liquor Warehouse Vernon, Beverly Corners = Voyage), brochure (Andrew Hilton, Liquor Plus, Six Mile, Hideaway, Crowfoot) or blocked (Lansdowne, Lennox) | Other importers' old lists: yes |
| Saved r/canadawhisky archive searched for "dusty", "hidden gem", "old stock" | 17 hits, two useful: dusty 2015 cask strength bottles "at a private store in West Vancouver"; "hidden gems" at Eastport | Re-run on older years when the Arctic Shift API is back (down 2026-12-22 night) |
| Whisky-list PDFs / sheets and Clover, Toast, CityHive, Buzzbasket, StoreRav pages in the crawl (`r6/ccx/lists.py`, `saas.py`) | Nothing in BC / AB | No |
| **Address guessing for every retail liquor licence** (`r6/dg/`: 2,614 BC + AB licences -> 124,998 `.ca` / `.com` names, resolved over 1.1.1.1 / 8.8.8.8 / 208.67.222.222 at 80 in flight; 5,804 exist, 3,343 unknown ones opened once, 192 liquor pages, 26 with their own product pages read by `cat1.py`) | **Found Econo Liquor, Edmonton** (add list). Everything else is mainstream, brochure, "ask in store" or delivery apps: MH2, Signature (Beaumont), Darby's, Liquor 56, Sunstone, Sky, Dewine, Oakfield, City Liquor, Max, Setters, Strawson, Time, JT, New West, Paramount, Sipping Prairies, Vinestone, Commons, Kitsilano Liquor Store | No. Quad9 throttles; do not use it |
| **HotShot Liquor, Stony Plain** (hotshotliquor.ca, from the 2025 crawl) | NOT a new store: second address of South Park Liquor (spliquor.ca), already tracked | No |
| Shop tenants on shared platforms listed straight from the URL index (`r6/ccx/plat.py`: square.site, company.site, wixsite, 24,155 myshopify, weebly, godaddysites, ueniweb, storerav; under 1 s each) | No BC / AB shop in the newest crawl. Random-ID Shopify shops with whisky pages are in Hong Kong, Singapore or the US | Same on older crawls, then no |
| Border and airport **duty-free shops** | West Coast (Surrey), Osoyoos / Kingsgate, Abbotsford: no product list. Coutts AB has one (couttsdutyfree.com) but all mainstream travel retail; its Duncan Taylor page is empty. Peace Arch: 403 | No |
| Four Haiku agents, 2026-12-22 (never-read shops; forum sightings; importer and festival lists; bait-bottle web searches), ~75 searches | No new store. Names without any site: Superior Liquor Mart and Devon Liquor (Devon AB), Cap Liquor (Calgary), Last Chance (Hinshaw). Not in BC / AB: Whisky Liquor Store, Mission Liquor (.com), Wooden Cork | No |
| Every website in the map data (OpenStreetMap + Overture, 1,556 hosts not in our notes, `r6/dg/osmh.py`, `links2.py`, `cat2.py`) | 180 have product-like pages, about 24 are shops. **2 AM Liquor, Calgary (winecalgary.com) looked golden and is NOT**: see below. Others mainstream or no prices (Speedy Liquor, Beer Bros x2, Kegs and More, Liquor365, Stony, Jasper Liquor Discounter, Gift It Up, Metro Liquor Kelowna, Neerlandia Co-op). Buzzbasket's own store sitemap lists only four liquor shops, all read | No |
| **winecalgary.com / 2 AM Liquor Co. (1110 Canterbury Dr SW, Calgary; AGLC 763723, licensed 2004): FALSE FIND** | Lists G&M Private Collection Milton 1949 $69,999, Macallan 1947 $39,999, Louis XIII Jeroboam "in stock"; Macallan 1937, Highland Park 50, Balvenie 40, Glenfiddich 40, GlenDronach 1968, Tomatin 1976, Benromach 1975 sold out. The old shop was real: archived copies show Balvenie 40 selling in 2020-21 and Tomatin 1976 in 2023-24. But the Shopify shop (`fidget-cubes.myshopify.com`) was password-locked by 2026-05-14 and is now "Store unavailable"; the domain changed on 2026-12-11 and serves a static copy from an Apache server behind Cloudflare. **Do not order from it.** | Every few months: a new 2 AM Liquor web shop |
| Home pages of every known liquor domain searched for a "rare / vault / whisky list / price list" link (`r6/rarepg/go.py`, 3,119 domains, about 2,700 opened) | Aligra is the only new BC / AB one. The rest are US shops, wine-kit shops or shops we track | Yearly |
| **Rare-item pages on brochure sites: FOUND Aligra Wine & Spirits, West Edmonton Mall (AGLC 767350). Best dusty lead so far** | https://aligrawineandspirits.com/Rare-Items (3 pages, 62 entries; DotNetNuke / EasyDNN articles, plain HTML, no block). Round 5 dropped it as "a price list with no stock signal": WRONG. Each bottle's own page carries `Availability SOLD` when gone, and blank prices look like sold or on-request ones. Not marked sold on 2026-12-23: Springbank 10 Local Barley $750, 17 Madeira Wood $1,500, 14 Bourbon Wood $1,300, 15 Rumwood $950, 21 $1,700 (none ever at a tracked store by name); Macallan 25 Sherry 2021 $4,200, G&M Macallan 20 Deep Sherry and 21 Sherry $750 each, Bladnoch 30 $2,200, Balvenie 30 $10,600, Laphroaig 27 $1,507, Glengoyne 30, Glenmorangie Grand Vintage 1998, Crown Royal Monarch 75th $399 and Texas Mesquite $250, Bell's royal decanters 1981 / 1982 / 1984 (no price shown). Marked SOLD: Dailuaine 34, Oban 21, Bunnahabhain 40, Pittyvaich 28, Glenmorangie Pride 1974, Crown Royal Cask 16 and XR Red. Photos of the Springbanks are the store's own (files dated 2024-10-24). **Upkeep:** archived copies show re-pricing and SOLD marks being added between 2024-04 and mid-2025 (Bunnahabhain, Oban 21, Macallan M, Cask 16, XR Red, Pittyvaich, Dalwhinnie), but no whisky added, sold or re-priced in any copy from mid-2025 to 2026-12-23, so today's stock is unproven. The store itself is active (news post 2026-11-02). Phone 780-483-1083 | Yes: check whether SOLD marks still change (`r6/ali/trace.py`). Same idea on every brochure site: `r6/rarepg/go.py` |
| Everything Wine and More, Sherwood Park AB (everythingwineandmore.ca, from the 2021-2023 crawls) | A real specialist shelf until 2023 (3,181 archived product pages: Bowmore 23 Port Wood, Bowmore 25, Cadenhead Glenburgie 15 and Glenrothes 22, First Editions Macduff 20, Dictador 24, Elijah Craig 12). Bought by Everything Wine; both domains now forward to everythingwine.ca, which blocks bots | No |
| Subdomains (shop. store. order. online. ...) of 4,003 more liquor / pub / hotel domains (`r6/sub2/`) | 101 separate hosts, no new BC / AB liquor shop | No |
| Ellement Wine + Spirits (Edmonton, Square, 914 products) and Bottle Jockey | Ellement: wine, cognac and armagnac only (de Montal 1975 $294), no whisky. Bottle Jockey: mainstream, site down (526) | No |
| Site guesses for ~40 specialist names never in our notes (Hicks, Liquor Select, Carlton Cellars, Swirl, Dundarave, Whistler Wine ...) | No BC / AB catalog | No |
| Shops from the 2019-2023 crawls | Prestige Liquor, Edmonton (prestigeliquor.ca: Lagavulin 21 and 30, Macallan 30, Glenmorangie 25; domain gone since ~2021, no new site) and Monashee's, Vernon (domain gone) | No |
| **ARC Liquor: stock lists on its own site show bottles its web shops hide** (FIXED 2026-12-23) | https://arcliquorstores.ca/arc-liquor-all-stores-product-finder links one dated list per branch. Cause: the branch web shops hide bottles with fewer than 3 left (Harvey Ave does not). `src/utils/arc_finder.js` now adds them for Guisachan, Revelstoke and Vernon Square (269 more bottles in the staged run), and Vernon 58th Ave is a new store (`arcvernon58`, 327 live, 202 of them only on the list; G&M Glencadam 28 $606, G&M Longmorn 15 $214). Glenmore (646) stays dropped: its list is mainstream too | Built; goes live with the next tracker run after the commit. Whistler (777) and Alberni (780) hide low stock the same way, so their "0 bottles at 1-2 left" says nothing |
| Crowfoot / Aspen "Collector's Library", Banff Wine Store price list | Blog posts only; the Banff page is empty | No |
| Sitemaps of 740 more BC / AB domains searched for old bottles and rare / price-list pages (`r6/smp/go.py`; 399 had one, 71 refused, mostly Shopify 429) | No new store. bin905.com = Craft Cellars (tracked); 41standmainliquor.ca and kanakacreekliquor.ca share one mainstream 3,902-page catalog | Yearly |
| Every saved catalog re-scored with SOLD-OUT bottles counted (owner 2026-12-22: Springbank counts even sold out; `r6/oos.py` + the raw folders, 183 + 207 catalogs) | **Liquor Lodge, Jasper** had been dropped as boring for low stock: its October list holds 89 allocated / old names (Springbank 18, 25 and Local Barley, Pappy Van Winkle 15 / 20 / 23, Bruichladdich 1985, Tamdhu 30). See the watch list row | After any new catalog pull |
| **WATCH: Liquor Lodge, 306 Connaught Dr, Jasper (780-852-2337)** | https://liquorlodge.ca/pages/what-happened-to-our-online-store: online shop paused after the 2024 wildfire, "plans to relaunch in 2027"; `products.json` now returns 0 products. Not trackable today | Monthly in 2027: `https://liquorlodge.ca/products.json` returns products = add it |
| Liquor on Wheels (liquoronwheels.ca) | Bot check on the home page; not probed further | No |
| **`.com`-type liquor domains that matched no licence or town** (`r6/com/go.py`: 46,651 names, US-looking ones and wineries dropped, 7,283 opened once; 2,908 loaded, ~2,100 dead, 849 refused, 473 Shopify 429) | No new BC / AB shop: only agencies, a distillery and two after-hours delivery services | No. 32 at a time was too fast: shared hosts (13.248.243.5 / 76.223.105.230, probably GoDaddy's site builder) stopped answering this IP at ~00:00 on 2026-12-23. Cap requests per host IP |
| Nine shops on that host (Lake Louise Liquor, LOL, LA, Loco, Liquor 52, Joe's, Liquor Ranch, Liquor Vault, Liquor Legends) | Still blocked at 00:45 on 2026-12-23, so read from archived copies (`r6/gd/wb/`): Lake Louise (wine, beer, monthly feature), LOL, LA and Liquor Vault have no spirits list. Joe's archived blank, Loco archived as a check page, Liquor 52 not archived. Live retry every 90 min, `r6/gd/log.txt` | Low odds |
| Inside pages of 597 BC / AB liquor, hotel and general-store sites searched by TEXT for old or allocated bottles (`r6/inner/go.py`, up to 14 pages each, 2 at a time per host IP) | See the ARC row. Rosslyn Liquor Store, Edmonton (rosslynliquorstore.com/liquor-and-beer/) names Macallan 25, Dalmore Castle Leod, Highland Park Freya and 21, Jim Beam Masterpiece: a static 2017 page with no prices, NOT trackable. Dewine's "Springbank" is its street name | Yearly |
| Older crawls finished 2026-12-23: 2026-21, 2025-05, 2024-10, 2023-06, 2022-33, 2021-31, 2021-04, 2020-40, 2020-10, 2019-35 (2018-43: no data returned), plus shop platforms (myshopify, square.site, company.site, wixsite) in the 2020-2023 crawls (`r6/ccx/plat_*.json`) | Beyond the shops logged above, no new BC / AB store: blogs, Ontario / Saskatchewan delivery services and US shops | No |
| **Older crawls, `.ca` part** (`r6/ccx/deep.py`) | 2025-38 done: HotShot (= South Park), Harvest Liquor Calgary (Bowmore Sherry Oak 18, Armorik in archived pages; live site answers 403), Booze Bros Olds (site dead). 2024-33 and 2023-40 done: Grey Tiger is Toronto; spkliquor.ca (Blanton's Gold) is a frozen Shopify shop (402); liquoronline.ca (Balvenie Forty) answers 403. Others running | Finish the list in `after.sh` |

## Best lead: Country Garden Liquor Store, Camrose AB (owner's tip, 2026-12-23)

AGLC 760773 (892185 Alberta Ltd.), 3911 48 Ave. https://countrygardenliquor.ca/rum/ says "over 360 varieties of rum" (cgliquor.ca forwards there).
- **The shelf is the best rum find of the hunt.** The owner holds a list the store emailed on 2023-12-04 (`~/Downloads/Rumlist.xls`: 522 rows; code, name, country, size, strength; **no prices, no
  quantities**). Of 402 full-size, unflavoured rums, 134 codes never appeared at a tracked store, among them Dictador Best of 1979 Extremo, Samaroli Fiji 25, Cadenhead Uitvlugt MPM 1993 / Grenada GMWE 20 /
  Mauritius 9 / Belize Travellers MBT 2007, Plantation Grenada 2003 / Nicaragua 2001, Appleton Joy 25, Kill Devil Hampden and Belize 15, Holmes Cay 2004 Fiji and 2007 Long Pond, Single Cask Nation Foursquare 11.
  By code only: some may be the same rum under a newer code.
- **No list we can read.** The site is a 2021 brochure on WordPress (WooCommerce installed, no shop; last page edit 2022-11; 64 media files, all photos). No shop, order or stock subdomain on either domain.
- **It has a live stock feed, on Google.** The store uses Pointy (pointy.com/shops/canada/alberta/camrose/country-garden-liquor-store): the till's scans go to Google's "See what's in store" panel. The Pointy pages
  now forward to a Google search, which bots cannot read.
- Liquor Connect recorded it for 31 of 2,308 rare codes in October, 10 of them on the 2023 list.
- **Wholesale check of the list, 2026-12-23** (`r6/cg/lc.py`, 399 codes): 256 codes have no store anywhere in Alberta (delisted), including every rare one, so this source cannot say whether the old bottles
  are still there; if they are, they are true dusties. The store is recorded for 51 current rums, all but one (a cream) also seen at a tracked store.
- Pointy item pages kept by web search show only Rumsons Spiced, Bumbu, Captain Morgan, Black Fox gin and soju. `r6/cg/wb_pointy.txt` = archive retry.
- **What would make it trackable:** a web shop, or a stock list with prices published anywhere. Re-check the site with the other brochure stores every month or two.

## Round 7 log (2026-12-23): online proof only

| Approach | Result | Repeat? |
|---|---|---|
| Date a brochure site's list from its page stamps (JSON-LD `dateModified`, `r6/ali/dates.py`) | Aligra's rare list is frozen at 2024-11-08: dropped | Use on any static list before believing it |
| Second catalogs of the stores that hide their last bottles | **LCH Group** (Whistler, Alberni, Ucluelet; lchgroup.ca) now runs its own sites with the whole catalog in one script file. **Ucluelet is new to us** (was DataDome): see the add list. Same data as Barnet for the other two: flag `low` = 3-4 left, bottles at 1-2 are left out there too, so no low flag means 5 or more | Monthly |
| Caperdonich at Ucluelet, is it unique? | No: same code as Vintage Spirits (`098506`, Caperdonich 25, $478 live) and Strath ($471 live). A real closed-distillery bottle in a live feed, but it does not pass the gem test. "5 or more" of a $445 bottle is unproven | - |
| Riverside (Penticton), Sidney, Four Seasons (that one is Regina) | No site of their own with a list (riversideliquorstore.ca now forwards to Angry Otter) | No |
| Firefly, Cambie St (best dead feed, 31 never-seen bottles) | Domain now an unrelated blog: closed or renamed | No |
| ARC Kelowna 632 (dead feed, 28 never-seen bottles) against the six current ARC lists | One of 28 still there (SMWS A7.1, Harvey, tracked): sold through | No |
| **Gap found:** `r6/inner/go.py` stripped scripts, never opened data files and skipped walled stores, so it could not have seen Ucluelet. Re-run as `r6/js/go2.py` (917 sites, scripts + same-site data files + embeds) and `go3.py` (473 liquor sites, 28 pages deep) | Ucluelet is the only site with old bottles in a data file. Embeds gave no new shop | Yearly |
| Importers' where-to-buy pages: 50 guessed importer domains in the archive (`r6/imp3/cdx.py`), and the live pages of 45 bottlers and distilleries (`r6/stk/go.py`) | Nothing new. SMWS Canada's exclusive stores are all tracked (KWM, Keg n Cork, Legacy, Strath, ARC Harvey; Edgemont in 2013). TS Global (Duncan Taylor), Icon, Gold Medal, Pacific and Secret Spirits name no stores; Scottish bottlers list only their importer | No |
| Aligra's other list: **Staff Picks** (https://aligrawineandspirits.com/About-Us/Staff-Picks) | Live and dated every month to 2026-12 (Springbank 15 in 2026-11, Angel's Envy 10 Cask 2025, Ardbeg 25 $1,558 in 2025-07), but ~7 items a month, no stock. The store is good; the site is not a catalog | Watch for a real shop page |
| Edgemont, North Vancouver (633 whisky / rum / gin, 87 rare) | Still frozen: last edit of any product 2024-12-02 | Monthly, one request: `wp/v2/product?orderby=modified` |
| Barnet sitemaps, for the bottles hidden by the low-stock cut-off | Each lists only two landing pages | No |
| StoreRav: Liquor Xpress, Team Liquor Lloydminster | Frozen imports (2026-03, 2025-12), mainstream | No |
| Glacier Liquor (Denman, Kingswood, Parkway / UBC) | Shopify shop has 0 products; "Order online" goes to Uber Eats (walled) | No |
| **Second try at every store that refused us or was down in October** (`r6/blk2/`, `blk3/`: 18 + 17 + 61 addresses, one request each) | **Liquor Lane, Canmore now answers: added.** Britannia (Calgary) and Lucky's (Nanaimo) answer but are brochures. Still 403: Harvest, Liquor Baron, Lansdowne, Partytime, Moose, Wine Cavern, Super Value, On The Rocks, Limitless, Kelowna Liquor, North Shore Liquor Shop | YES, every month or two: 3 of 20 blocked shops have opened since October |
| Shopify shops skipped while Shopify answered 429 (`r6/shq3/`) | Read: luckys.ca (a comic shop), Quick Stop, Wine Warehouse, Bring Me A Drink, Fizz, Vine Styles: nothing. Shopify pauses this IP after ~20 catalog pages at 2 s each | Slower pace |
| **Pointy** (Google's till-scanner stock pages, `pointy.com/shops/canada/...`: small shops with no website) | Live pages now forward to a Google search, so nothing to track. Archived addresses name the shop and the bottle: 9 liquor shops in the Wayback copy (`r6/pty/`), e.g. 7 Degrees, Edmonton (GlenDronach 21, now a brochure) and Vintage Wine & Spirits, Grande Prairie (Blanton's, site dead). Common Crawl copies: see `r6/pty/pq_*.json` | No after the crawl copies |
| Archived pages of 24 GoDaddy-hosted stores (`r6/gd/w2/`) | All brochures except **GD Liquor (LRS 195194, Vancouver airport)**: it had an Ecwid shop, `gdliquorstore.company.site`, now "not available". October wrongly logged it as a brochure | Read its archived whisky page |
| **Shops hosted on a builder's own address** (`r6/bld/`): 133,967 tenant host names pulled from the saved web graph (Square 105,635, Ecwid 14,445, BigCommerce 8,246, Lightspeed 1,292, plus Webflow, Netlify, Vercel, Bigcartel ...), matched to 32,352 licence names and 695 towns; 524 liquor-named ones fetched | No BC / AB shop beyond Metro Vino and Lucky's. Square pages list "CAD" everywhere: the real sign is `"country":"CA"`. Unread remainder is US school "spirit stores". Tenants with no liquor word in the name cannot be told apart | No |
| **Re-probe of all 526 sites October logged as brochure / empty / no shop** (`r6/hl/re.py`, `woo.py`; one home page each, then the shop API) | **Highlands Liquor now has a shop: added.** Still nothing at Glenora (50 items, none whisky), Kings Way, Darby's, New Happy (no prices), Liquor 56, Buzz Buddy. Liquor Island (Eagle Rare 25, Weller Millennium) is in California. Shopify ones (Wiseguys "Whisky Library", Liquor Lodge, Cascadia, My Liquor) answered 429: `r6/hl/wg.sh` retries | YES, with the blocked stores, every month or two |
| **Rocky Mountain Wine Spirits Beer looked like a find and is already tracked** (`rmwsb.js`) | Run `python3 -I audit/dusty-2026-12-22/r6/tracked.py <host>` before calling anything a find | n/a |
| Pointy through web search (`allowed_domains: pointy.com`, 3 searches) | Works where the archives fail, but the pages are undated copies. Shops named: Baseline (tracked), KWM, Shop N Save, Country Garden (own section), Hammond Bay, Nanaimo (= Mid Island Co-op, 4700 Hammond Bay Rd, tracked chain) and Sparks Brothers, Grande Prairie (no site at the guessed addresses) | One search per rare name, at most |
| GD Liquor's archived shop (2024-01, 60 whiskies) | Mainstream; shop closed | No |
| **Connosr forum** (collectors' posts, 2009-2020), first pass: 10 threads incl. "The Great 2013 Dram Adventure" (a shop-by-shop Calgary trip) | Only known shops named: CSN (Glenfarclas Family Casks 1961-90s on display in 2013, none listed now), Crowfoot, Co-op, Willow Park, KWM. A Haiku agent is reading the rest (2026-12-23) | Not these 10 |
| **Swigdex** (swigdex.ca, daily price index of 51 Canadian retailers): 657 whisky / rum / gin / bourbon pages read (`r6/br/sw_rows.json`) | 28 of the 51 retailers seen; every BC / AB one is tracked or already judged (Sip, Sandy Lane) except a bare "Market" (AB, one Captain Morgan row, not identified). Useful as a price cross-check, not for finding stores | No |
| **`.ca` hosts with 3+ drink-category page addresses, whatever the host name** (Haiku agent, `r6/wdc/agent/`; Common Crawl 2026-51, all four `.ca` files) | 926 hosts, 457 new. No liquor store worth adding. The agent also dropped 338 hosts missing from the 2024 product data; read by name afterwards: Alberta Wine & Spirits, Calgary (albertaliquors.ca, 784082 / 785329: 115 mainstream products, every price $0) and WhistlerWine.ca (215 wines and beers, no spirits) | No, until a newer crawl |
| **Flipp flyer search** (`backflipp.wishabi.com/flipp/items/search?locale=en-ca&postal_code=&q=`, plain GET, no key; `r6/src2/fl.py`: 16 BC / AB towns x 8 words) | Weekly sale items only, about 10 liquor merchants, all big chains, none in BC but Wine and Beyond. New name: Real Canadian Liquorstore (Blanton's $75), no catalog: dropped row | Good for sale prices, not for finding stores |
| Other inventory services (Haiku agent, `r6/src2/`) | Locally.com and CellarTracker 403; Vivino lists wineries; NearSt, GloriaFood, Menufy, ChowNow, BeerBoard, Mobi2go: no BC / AB liquor retailer. Not tested: Toast, Clover, TouchBistro, Commerce7, Reebee, Instabuggy, DigitalPour, Untappd venues | Only the untested ones |
| **Connosr, the rest** (Haiku agent plus my own read; 890 thread addresses from the archive's 2025 list, ~58 threads, all 78 pages of "Which bottle did you just buy", all of "Bars, pubs, whisky stores") | No new shop. Named: KWM, Co-op, Crowfoot, Willow Park, CSN, Andrew Hilton and Wine Cavern (Lethbridge), Liquor Depot, Real Canadian. "Vintage Cellars, Victoria" is most likely the Australian chain | No |
| Wine-Searcher merchant pages, by web search only (the site blocks bots) | Names we track or know (Prestige, Highlands, Richmond Hill, deVine, KWM, BSW) | No |
| Award lists (ABLE BC, ALSA) and small-town searches, 3 web searches | Only names we know. Hume Hotel Liquor Boutique, Nelson: good scotch claimed, no catalog | No |
| Shopify shops never read because of 429 (`r6/shq2/`): 412 domains, checked through archived home pages for BC / AB addresses | All 38 `.ca` names and the 16 `.com` names that could be Canadian: distilleries, gift baskets, wineries, Glacier (empty shop), Spirits of Mt Seymour (= Liquor Valet, already ruled out). The rest are US names | No. Shopify answered this IP again at 07:30 |
| **Old-price test** (`r6/oldprice.js` for 203 Barnet crawls, `oldprice2.py` for 148 other saved catalogs): in-stock bottles at 75% or less of today's median tracked price, i.e. never re-priced | The best dusty detector so far: with no hints it ranks Sierra Springs first (8). Untracked: Firefly 3 (closed), Edgemont 1 (frozen), International Liquor 6 (dead). No untracked live shop scores | YES, on every new catalog: it is free |
| Same test on tracked stores (`r6/olddeal.js`) | **Liquor Ex Outlet, St. Albert (tracked): Highland Park 25 $352 (next cheapest $1,100), Octomore 6.1 $160, Sazerac 18 $181, Glenlivet 21 Archive $179, Midleton VR $180.** NOT proven: a cart takes 50 of the Highland Park, and none of 386 matched products went out of stock since October | Watch whether any of them sells |
| International Liquor cart test (`r6/intl/r2/`) | The hidden shop forwards every cart link to internationaliquorstore.ca, now a parked page. Nobody can buy: abandoned | No |
| LiquorOnline.ca (Alberta website builder, 403 live; archived copy) | Portfolio is template filler, no client list. Old client subdomain citycellars.liquoronline.ca is casino spam | No |
| BuzzBasket store list (`sitemap-stores.xml`) | 4 liquor shops: Liquor On The Rocks and GP Liquor Warehouse (both on the add list), Beer Bros x2 (mainstream) | When new shops join |

## Round 5 (2026-12-22): new sources, new stores

**Sherbrooke: RELAUNCH DECIDED (owner, 2026-12-22), through Barnet shops 714 + 753. Not built: the owner said no scrapers yet.**
- **Bottles are real:** 262 distinct whisky / rum / gin in stock (group `SPIRITS`; about 5 of those are non-alcoholic). 209 codes are in our own October data, 250 are sold at
  another tracked store, and the 10 in neither are Alberta craft bottlings, non-alcoholic spirits and a minis set. All 42 of the priciest are also at a tracked store.
- **Prices are per bottle, no case pricing:** 200 of 209 are within 5% of our October price (median ratio 1.000); against other stores the median is 1.05x and nothing is above 1.5x. The one apparent
  outlier, Brinley Gold Spiced (744086, a third of the "October price"), is the known code clash with Yellow Spot; the existing collision split already covers `sherbrooke`.
- **Gate before relaunch: see stock move.** 0 of 3,736 quantities changed between 20:45 and ~22:00 PT on 2026-12-22 (late evening in Alberta), while control shops changed 0.6-1.3% over the same window. Signs it is
  live: 61 negative quantities at 753, including -1 on a product added within days, and product ids next to the platform's newest. It may sync on a schedule. Re-run `r6/shb_read.py` in the daytime.
- **Gate result 2026-12-23 07:56 PT: shop 714 is LIVE** (111 of 1,623 counts changed since the evening before, mostly +12 / +6 deliveries, 14 prices changed, 53 new rows). **Shop 753 (Ottewell) has not moved yet**
  (0 of 2,166): read again in the daytime; if it stays frozen, relaunch on 714 alone.
- **Build notes:** one chain, key `sherbrooke`, `locations` 714 and 753, group `SPIRITS` only (the name classifier lets in barrel-aged beers and glassware from other groups), lowest in-stock
  price (55 bottles are priced differently at the two shops), drop non-alcoholic and mini sets.

It is a PARTIAL restore: of the 636 bottles live
in our last good scrape (2026-10-12), 208 are in stock on Barnet, 9 are listed sold out and 419 are not listed at all, including the top end (Yamazaki
Bourbon Barrel, Bowmore 30, Laphroaig 20 LMDW, Black Art 11.1, GlenAllachie 21 Batch 6). Nearly every bottle carries a real product code, so history resumes on the same SKUs. No third
Sherbrooke shop on Barnet. High Point stays out: shop 125's API and product pages still carry `price: null` and `disable_prices: true` (2026-12-22), and
`guardLargeCategoryOnly` refuses a scan with no prices.

**Sherbrooke has a second front door.** Its own site is behind a Cloudflare challenge (dropped 2026-12-18), but both shops publish an open
catalog on Barnet (714, 753). Identity is certain: address and licence match, 136 and 161 names match our last Sherbrooke data, and the sampled prices
agree to within a cent. Missed because the October Barnet crawl skipped both ids (Sherbrooke was tracked then). Owner approved
using it; nothing on Barnet is blocked. Lesson: before calling a walled store
"no other source", look its name up in `audit/store_hunt/r2lm/bn_meta.jsonl`. High Point's Barnet shop (125) is also live (2,168 of 2,458 quantities changed since October) but still hides
every price, so it stays dropped. No other walled store has a usable Barnet twin; the other 101 unread ids are cannabis shops, demos and non-liquor.

New, untracked and qualifying (platform detail):

| Store | Catalog | Platform | Why |
|---|---|---|---|
| **Cellar Door, Canmore** | https://shop.cellardoorwine.ca/spirits/scotch/ | Lightspeed C-series; `/spirits/<cat>/page1.html?format=json&limit=100` | Tiny (29 W/R/G) but mostly independent bottlers: Signatory Caol Ila 2012 100 Proof $129, Craigellachie 17 $204, Inchgower 14 $182, Cadenhead Glen Garioch 10 $102, Kilkerran 12, Longrow, Edradours, Rum Nation Panama 21. The shop is on a subdomain its own site does not link to, so three earlier rounds called it "no catalog" |
| **Klassy Liquor, Edmonton** | https://klassyliquor.ca/shop/ | Woo Store API (1,256 products, 160 whisky / rum in stock) | Signatory Vintage $665, Archives single malt $226. Vague titles; sku `ARH-179` |
| **Liquor On The Rocks, Grande Prairie** | https://liquorontherocks.ca/shop/hard-to-find-bottles | custom site, JSON-LD on `/p/<slug>` pages, sitemap lists all | Bowmore 25 $561, Lagavulin 11 Offerman, Redbreast 12 CS, Talisker 8 SR, El Dorado 21. AGLC licence 814541 |
| **Mixed Culture Beer Shop, Canmore** | https://mixedculturebeershop.com/products/ | Ecwid / Lightspeed E, sid `112671015` | Blanton's $99, Kilkerran 12 $96 in stock |

| **King Liquor, Fort Saskatchewan** | https://fortsaska.kingliquor.ca/shop/ | Woo Store API, real counts (2,424 in stock, 288 W/R/G) | Canadian Club Invitational 15 Sherry Cask $95 [3], Aberfeldy 21 [1], Matusalem 18, El Dorado 21, McClelland's Speyside. AGLC 777759 |
| **King Liquor, Blackfalds** | https://blackfalds.kingliquor.ca/shop/ | same (528 in stock, 107 W/R/G, 60 of them at 1-2 bottles) | Bowmore 18, Jefferson's Reserve, El Dorado 5, Forty Creek Foxheart: a thin old shelf. AGLC 781677. `search=` also returns ~8,000 sold-out rows (Balvenie 1971, Macallan 30): filter `stock_status=instock` |
| **GP Liquor Warehouse, Grande Prairie** | https://gp-liquor-warehouse.buzzbasket.ca/ | BuzzBasket delivery marketplace, JSON-LD on `/products/<slug>`, list in `sitemap-products.xml` (`/api/` is disallowed) | Craigellachie 17 $140, Aberfeldy 21 $150, Antigua Solera 21 $60, Scallywag Alberta Edition $67 |

Watch: **Barnet shop 781** exists and is empty (2026-12-22): a new shop being set up. Out: RockHead (Halifax, and 403), Gibson & Co (Ontario cafe),
City Cellars / Neighbourhood group (tracked), Cascadia and Barnet 409 / 412 / 502 / 522 / 652 (re-read under the low bar, nothing).

Sources that worked: **Overture Maps places** (S3 parquet via duckdb: 3,573 BC / AB places, ~1,050 hosts, `osm/overture.json`), **OpenStreetMap** `shop=alcohol|wine`,
a **sitemap grep** for rare names (`osm/smap.py`), and the **Common Crawl URL index** (`cc/`: every `.ca` URL whose path has a rare whisky
name; keep to ~1 request at a time or it answers 403). **Unlinked subdomains** (Common Crawl hosts +
bulk `dig`): `shop.cellardoorwine.ca` and `<town>.kingliquor.ca` are on no link from the main site (`leduc.kingliquor.ca` has a wrong certificate, unread). The same
check on 366 known `.com` stores found nothing new. Looked good but out: Wine Calgary / 2 A.M. Liquor (real store, but the site is a static
copy of a ~2017 Shopify shop: Balvenie 40, Benromach 1975), Liquor Lodge (products withdrawn), Cheers Didsbury's Glenkinchie 27 and Darby's
(sold out), Wainwright (`/rare/` page names no bottles). Already tracked, do not re-report: TAG, Marquis, Twisted Spirits, Liquor Barrel, RMWSB.

## Search methods: what was tried

| Method | Result | Reusable? |
|---|---|---|
| **Delisted-code scan** (best new method): in-stock whisky / rum whose product code is on neither Alberta's live wholesale list (Liquor Connect; 7,120 of 16,957 spirit codes there are delisted) nor live BCL, and at <= 3 tracked stores | Benchmarks confirm it: John B ranks first of 154 Barnet shops, Sierra Springs second; 83% of Liberty's coded listings and 64% of John B's are on neither list. Found Berezan 47 and Big Ridge | `delisted.py`, `delisted_un.py`. Works on any catalog with product codes; many hits are BC-only craft, so read the names |
| **Lower-bar rescan** of October's rejects | Outpost, Cougar Ridge | `lowbar.py`, `special.py` |
| **Barnet id sweep** (1-1000) | 5 new shops (776-780) | Monthly: new shops keep joining |
| **Allocated-bottle stockists** (Liquor Connect) | Metro Vino, The Wine Shop; most other names have no catalog | `alloc/run.py`. Alberta only; delisted codes return no stockists |
| **Certificate logs** (crt.sh) for platform subdomains | Works but rate-limited (429). gulp: 131 hosts, the JAK's signal; Barnet, Cornervine and BottleNose use wildcard certificates, so their shops do not show | `ct/`. Query one name a minute |
| **DNS fingerprint of every known domain** (round 4): `www / shop / store / order / online / products / shoponline / buy` on 1,884 domains; CNAME or IP gives the platform (Barnet = 192.99.16.213, CityHive = hosting.cityhive.app, Shopify = myshopify, StoreRav, gulp) | No new qualifying store. Live but mainstream: Wiseguys (wiseguysliquor.ca, now Shopify, 46 W/R/G, Highland Park 18), Timio's Whitecourt (StoreRav `timios`, ~94 W/R/G). Not useful: Quick Stop (no whisky), Canyon Creek (404), Park Plaza (Arizona), spliquor.ca (= tracked South Park) | `dnsfp/run.py`, ~1 min, touches no shop site, so it is also safe for walled stores. **Re-run monthly and diff `ans.json`: a store moving to Barnet or Shopify shows here first** |
| **2013 price list** (round 4): BC Liquor's May 2013 list (Wayback copy) minus the August 2026 list = 572 delisted spirits; look for those codes in stock | John B ranks first again (67 hits), but every untracked live shop has only everyday brands that private stores can still order (Lemon Hart, Irish Mist, Mount Gay XO). A delisted BC code is NOT proof of an old bottle | `dusty13.py`, `bcl/`. The open-data site now holds only one historical file |
| Licensee names -> guessed domains | 1,789 of them resolve; Cork & Barrel-type shops were not found this way | Done |
| Bottle name -> store web search; store-pick / IB demand search; Chinese-language search | Nothing new | Exhausted |
| BC shops outside Barnet; boutique / fine-wine shops | Nothing new | Done |

**Watch list (DNS already points at Barnet, shop not open yet on 2026-12-22):** store.uclueletliquorstore.ca (was BottleCapps, walled)
answers 404 from Barnet's server. (store.gatewayliquorstore.ca does too, but Gateway, shop 426, had only ~8 W/R/G in October.) Re-check monthly together with Barnet ids above 780.

**Still untried:** (1) the delisted-code scan on non-Barnet catalogs that expose codes; (2) IB importers' "where to buy" pages; (3) a
CityHive shop list (US-heavy, low odds). Down when checked: the Berezan gulp API (503); Galaxy's iOrders menu ("Restaurant not active").
Saskatchewan (private stores since 2016): judged low odds for real dusties, not searched; the one store seen (Urban Cellars, Swift
Current) had only current cask-strength bottles.

**Conclusion after round 5:** round 4 called the search "close to exhausted" and was wrong: map data, the Common Crawl index, unlinked
subdomains and the never-read Barnet ids gave eight more stores. What is left is thinner: sites that answered 429 or timed out
(glacierliquor.ca, rustwine.com, camroseliquor.com, liquorpro.ca), and monthly watching (Barnet 781+, DNS diff, JAK's).

**Barnet filler counts (2026-12-22):** some API pages come back with `on_hand: 100` and `available_for_sale: true` on all 15 rows, sold-out rows
included (Sherbrooke 753: 28 pages on the third quick read, one page even when read at ~1 request a second; also seen at 776 and 779). Leave
100s out of any liveness comparison. Effect on our own data is small so far: across 3,381 saved versions of the 58 Barnet
stores' files since 2026-11-20, only four one-run appearances of 2+ bottles, three of them at Liquor On McLeod (which also returns partial
overnight catalogs) and one of three bottles at Urban Liquor; none is confirmed as filler. October comparisons re-checked: Cork & Barrel, Drinks 4 Less, Broadway, Berezan and Big Ridge hold up.

**Guard added 2026-12-22 (uncommitted at the time of writing):** `src/utils/barnet.js::fetchBarnetPage` re-requests an all-100 page three times, then
fails the category so the old data is kept and the retry run picks it up. Damage measured on the 28 filler pages: 140 of 420 rows were really sold out.
Not reproducible on demand (0 filler in ~340 later pages, up to 10 at once). None of the 73 tracked shops with a saved crawl has a whisky, rum or gin category entirely at 100.

**Correction, Franco's is NOT frozen:** the 0-of-873 figure was Barnet shop 493, a feed we do not use. Our adapter reads their Shopify
site (`francosliquorstore.com`), which is live: products created 2026-12-21, and since the 2026-11-06 trial scrape 7 new, 13 gone and 5 price
changes. Lesson: check which source the adapter reads before calling a tracked store stale.

**Range per store (2026-12-22, distinct in-stock whisky + rum + gin, counted with the tracker's own classifier; approximate).** Barnet prices here are pre-tax:

| Store | Bottles | Rarest or most allocated in stock |
|---|---|---|
| Cask & Barrel | 374 | Glenfarclas 30 $1,133 (1); Redbreast 27 $811 (1); Pittyvaich 30 $730 (2) |
| Cork & Barrel | 318 | Highland Park 25 $1,500 (1); Blair Athol 23 $680 (5); Speymalt Macallan $505 (6) |
| Sherbrooke (both shops) | 262 | Bowmore 21 Sherry Oak $733 (10); MoM Teaspoon 36 $346 (3) |
| Liquor On The Rocks | 351 | Bowmore 25 $561; Glenlivet 21 Archive $340 |
| CSN Wine | 335 | Tullibardine 25 $315 (1); Clynelish 18 $355 (5); El Dorado 25 $386 (5) |
| Costless | 308 | Balvenie 25 $1,123 (1); BenRiach 22 peated $280 (2) |
| King, Fort Saskatchewan | 288 | Aberfeldy 21 $250 (1); Canadian Club 15 Sherry $95 (3) |
| Berezan | 239 | BenRiach 1998 $311 (4); Benromach 21 $262 (6) |
| Broadway Int'l | 204 | Yamazaki 12 $360 (12) |
| Cougar Ridge | 201 | Blanton's $105 (3) |
| Drinks 4 Less Cloverdale | 175 | OMC Orkney 14 $194 (1); OMC Croftengea 14 $190 (1) |
| Klassy | 157 | Unnamed Signatory $665 (2) |
| King, Blackfalds | 108 | Bowmore 18 $150 (1) |
| The Wine Shop | 95 | Kilkerran 12 |
| Metro Vino | 52 | Cadenhead Craigellachie 18 $151 (6); Cadenhead Bowmore 10 $96 (6) |
| Outpost | 37 | Balvenie 21 $649 (1); Kilkerran 12 $92 (1) |
| Cellar Door | 29 | Signatory Craigellachie 17 $204; Kilkerran 12 $98 |
| Mixed Culture | 28 | Blanton's $99; Kilkerran 12 $96 |
| Big Ridge | 18 | Glenlivet 21 Archive $430 (1) |
| GP Liquor Warehouse | 359 listed | Craigellachie 17 $140; every product says in stock, so sold-out ones may be included |
| Jimmy's | 258 listed | Canadian Club 41 $250; stock not checked for the rest |

**Liveness rule that keeps mattering:** good bottles on a dead feed are the commonest false find. Compare quantities with the
October crawl first. The Liquor Hutch lists Highland Park 40 (11 in stock), Bowmore 40 (10) and Laphroaig 30 (19), but 0 of 66
prices or quantities changed since October and the counts look like filler, so it stays out.

**Imperial King legitimacy check (owner asked if it is a scam):** **HOLD (owner suspicious, 2026-12-22).** The STORE is real; that the WEBSITE is the store's own is unproven, because every matching detail (name, address, phone, WeChat) is public and copyable. For: site phone 780-463-8333
independently listed for 5724 75 St; site WeChat "Leolin" matches the store's Instagram "Lin Leo" and the licence
manager's surname; prices are at market, not below it; Liquor Connect (October data) listed the two licences
with 42 specialty SKUs, including Springbank 5 / 10 / 12 CS / 15 / 18, Kilkerran, Hazelburn, Longrow, Ardbeg 19 / 25 / Y2K,
GlenAllachie 30 Batch 4 and Glengoyne 30 (several are on the site now); the five Local Barleys were not among them. Against: domain registered only 2026-10-06, Hotmail address, generic stock photos, no SKUs or quantities, so
stock is unproven. .ca registrant is redacted (individual). Do not onboard until the store confirms the site is theirs, by phone using a number NOT taken from the site.

### Round 1

Round 1 done: five new Barnet shops found, none onboarded, no adapter written. Next: look for more stores (see "Next
leads"). Owner, 2026-12-22: research only for now, no scrapers.

## Candidates: detail from the earlier rounds (the add list above has the current verdicts)

Counts are in-stock whisky + rum + gin LISTINGS (sizes count separately, so not the strict distinct-product count),
crawled 2026-12-22. "Low" = 1-2 bottles left. Each was crawled once, so stock movement is NOT confirmed yet.

| Store | Barnet shop | View the catalog | In stock | Low | Notable | Verdict |
|---|---|---|---|---|---|---|
| Cask & Barrel, West Kelowna BC | 779 | [all](https://barnetnetwork.com/shop/779-383/products) · [scotch](https://barnetnetwork.com/shop/779-383/products?category=Spirits&sub_category=Scotch) | 351 | 63 | Glenfarclas 30, Pittyvaich 30, Redbreast 27 / 21, Knob Creek 18, Deanston 23 OMC, Jameson 18 Limited Reserve. Sold out but listed: Blanton's, E.H. Taylor, Michter's 10, Longrow, Laphroaig Triple Wood | **Add** |
| Costless Liquor, Prince George BC | 776 | [all](https://barnetnetwork.com/shop/776-379/products) · [scotch](https://barnetnetwork.com/shop/776-379/products?category=LIQUOR&sub_category=SCOTCH) | 263 | 25 | Balvenie 25, BenRiach 22 peated, Kincardine 7, Glen Grant 18 | Worth adding |
| Metrotown Liquor, Burnaby BC | 778 | [all](https://barnetnetwork.com/shop/778-382/products) · [scotch](https://barnetnetwork.com/shop/778-382/products?category=SPIRITS&sub_category=SCOTCH) | 213 | 13 | Masahiro 12, Royal Salute 21; mostly current | Maybe |
| Alberni Liquor Store, Port Alberni BC | 780 | [all](https://store.alberniliquorstore.ca/products) · [whisky](https://store.alberniliquorstore.ca/products?category=SPIRITS&sub_category=WHISKEY) | 169 | 0 | Mostly current | Low priority |
| Whistler Liquor Store, Whistler BC | 777 | [all](https://store.whistlerliquorstore.ca/products) · [whisky](https://store.whistlerliquorstore.ca/products?category=SPIRITS&sub_category=WHISKY) | 139 | 0 | Mostly current | Low priority |
| **CSN Wine** (Centre Street North Liquor), 1716 Centre St NE, Calgary AB | WooCommerce, open Store API | [scotch](https://www.csnwine.com/product-category/spirit/scotch/) | 332 | 71 | Tullibardine 25, Clynelish 18, OMC Auchentoshan 21, Sovereign North British 21, Bowmore Vaults 1st, Shinobu 15, Benromach 15, Glenfarclas 105. Live: 1,527 of 1,839 comparable quantities changed since 2026-10-09. AGLC licence 748315 | **Add** |
| **Imperial King Liquor**, Edmonton + Spruce Grove AB | Shopify | [whisky](https://imperialkingliquor.ca/collections/whisky) | 35 (all whisky) | n/a | 8 Springbank (5 Local Barley, 17 Madeira, 18, 21), 5 Glenfarclas Family Cask + 50, Rosebank 21 / 31, Ardbeg Y2K / 19 x2, G&M Coleburn 1972, Bowmore 40, Port Askaig 45, Yamazaki 18 | **HOLD** (site ownership unproven) |
| **Cork & Barrel Spirit Merchants**, Oak Bay BC | 774 | [all](https://barnetnetwork.com/shop/774-378/products) | 314 | 31 | Highland Park 25, Bunnahabhain 25 / 14, Blair Athol 23, G&M Speymalt Macallan, Glenfarclas 25 / 21 / 17, CC 41, First Editions Craigellachie 15, Hepburn's Aultmore 12, Bowmore Vault, Benromach Organic. LIVE: 1,948 of 2,500 quantities moved Oct-Dec | **Add** |
| Drinks 4 Less Cloverdale, Surrey BC | 764 | [all](https://barnetnetwork.com/shop/764-372/products) | 177 | 115 | OMC Orkney 14 / Croftengea 14, Balmenach 14, Auchroisk 9, Hepburn's Miltonduff 8, Amahagan. LIVE. Sister of the tracked Burnaby shop 763 | Worth adding |
| Broadway Int'l Wine & Spirit, Vancouver BC | 739 | [all](https://barnetnetwork.com/shop/739-360/products) | 200 | 52 | Yamazaki 12, Michel Couvreur Overaged, Arran Sherry Cask, Kilchoman Sanaig. LIVE | Maybe |

Adapter notes: Imperial King is Shopify with no SKUs and every row "available"; both licences are in the AGLC list
(785489 Edmonton, 775639 Spruce Grove). Cork & Barrel, Drinks 4 Less Cloverdale and Broadway were crawled in October
and marked INCLUDE in `round2-bc-lm-residue.md` but never reached an adapter or `docs/dropped-stores.md`. The first five are Barnet, so config-sized (copy `src/stores/johnb.js`). Cask & Barrel also has a `new`
category (64 in-stock rows, mixed spirits) and lists sold-out rows (`available_for_sale: false`). Costless truncates
names to ~20 characters, which will hurt linking.

## Ruled out: do not re-check

- **Agent `reverse` (done):** 15 bottle-name searches, no new BC/AB store. Do not repeat this method.
- **Allocated-bottle search (owner idea, 2026-12-22):** Liquor Connect stockists of 163 allocated / collectible SKUs (Buffalo
  Trace, Michter's, Japanese, Springbank, Octomore, Ardbeg 19 / 25...), ranked in `audit/dusty-2026-12-22/alloc/rank.json`
  (`alloc/run.py`). Tracked stores fill the top, so the signal works. Untracked leads were handed to agent `ab` for a
  catalog check. A listing means the store is recorded as carrying the SKU, not that a bottle is on the shelf.
- **Agent `ab2` (done):** CSN Wine (above) was a fourth October INCLUDE that never got an adapter or a dropped row. Weak: Cougar
  Ridge, Calgary (Square, https://www.cougarridgeliquor.com/, ~101, in-stock whisky 111 -> 55 since October) and The Wine Shop / J. Webb
  (Cornervine platform, https://thewineshopyyc.cornervine.com/, 15 scotch in stock). `imperialliquor.ca` (Calgary) is a different,
  unlicensed-looking brochure site, not Imperial King. Nothing else worth adding; data in `agent_ab2/`.
- **Agent `ab` follow-up (done, last agent):** nothing new for the add list. `urbancellarsliquor.com` (Ecwid 86582064) is a Swift Current,
  SASKATCHEWAN store, not Calgary's Urban Cellars: A'bunadh, Redbreast 12 CS; outside BC / AB. Common cask-strength or Hibiki Harmony only,
  so not added: Royal Canadian (Indri Dru CS), 1 AM (Barnet 755), SIP, Cork Fine Wine, Sandy Lane. Nothing qualifying: Liquor Lodge, Vine
  Styles, Unwined, Booze on Wheels, iLiquor, Liquor Box, Right Liquor, Edge, Cheers Didsbury, Northmount, Upten, Liquor Union, Southwest,
  Beer Shak, Kegs Unlimited. Shopify ones were searched by keyword only (429 on full pulls). Aligra's Rare-Items page (Springbank Local
  Barley, 17 Madeira, 21, Yamazaki 18) is a price list with no stock signal.
- **Agent `ab` (done):** Metro Vino, Calgary (custom shop with `data-on-hand` + CSPC,
  https://shop.metrovino.com/product-theme/spirits-liqueur/whisky/, 52 W/R/G): Cadenhead Bowmore 10, Craigellachie 18, James Eadie
  Inchgower 12 CS, Kilkerran 12, Longrow: **Add**. The Wine Shop / J. Webb (Kilkerran 12, Longrow; 96 W/R/G): **Add**. Both sites are
  linked from the website Liquor Connect lists. No usable catalog: Andrew Hilton, Cellar Door, Crowfoot / Aspen, Wainwright, Crossroads,
  Aligra (price list only), 97 Street, Owen's, Eastport, 11 Star, Sparks Brothers, Bottle & Cork.
- **Lower-bar rescan of the October drops** (`lowbar.py`, `special.py`): flips to **Add**: Cougar Ridge (Blanton's $105) and Outpost Wine,
  Fort McMurray (Barnet 759, Kilkerran 12 and Balvenie 21, 1 each on 2026-12-22). Outpost is live (161 of 203
  shared quantities changed since October). Dead: The Liquor Cabinet (Barnet 538, Old & Rare Dufftown 30; 0 of 778 changed). To refresh: Jimmy's (CC 41), Galaxy (El Dorado 25), Berezan WG (BenRiach 1998). Firefly (Barnet 415) has the bottles but its feed is dead (0 of 2,444 changed).
- **Agent `boutique` (done):** no new store beyond the add list. Imperial King: licence manager Lin Wen Sheng's phone ends 5289 and the
  site's WeChat is Leolin5289 (a better tie, but the licence list is public). Mainstream only: Olympia, Vine Styles, Cork Fine Wine.
  No readable catalog: Spirits West, The Naughty Grape, Oak & Vine, Glenora, Britannia. 403: Limitless, Liquor on Wheels.
- Dead on 2026-12-22 (0 quantity changes since October): Barnet 447, 502, 627, 666. Live but nothing qualifying: 81, 102, 573, 755.
  Buy Buy Liquor 50 Ave: live, mainstream only.
- **Agent `picks` (done):** no new store. Liquor Connect stockists of 1,834 rare / IB / cask-strength SKUs (506 AB
  stores) are in `agent_picks/stores.json`. High counts but no readable catalog: Chateau Louis 68, Aspen / Crowfoot 40,
  Andrew Hilton 22, Cellar Door 21, Liquor Lodge 19, Eastport 15, Vintage Grande Prairie 14 (Kensington has 248).
  Walled (BottleCapps / DataDome): Urban Cellars (Calgary), Wine Cavern (Lethbridge). Demand-side search is exhausted.
- **Agent `bc` (done):** nothing worth adding. Rejected: theliquorstore.net (43 mainstream), Square shops Cassidy Inn,
  Richmond Liquor Store Merchants, Broadway Liquor, Mission Springs. Only lead: Tipple (Fernie), shop at
  tippleliquor.com behind DataDome, so CI / VPN egress only. No readable catalog: Liquor Planet (Langford), Hideaway
  (Salmon Arm). Untested: most StoreRav slugs, glacierliquor.ca (429), Sunstone (Delta).

- Round 2: Liquor Valet (N. Vancouver, unlocked, 381 in stock, but only ~6 interesting), Cascadia (46 spirits, none
  rare), Klassy Liquor (Edmonton-area Woo, 2 Signatory rows with no detail), Burquitlam 772 (3 spirits), Burrard Public
  House 316 and Lennox Garden City 486 (mainstream), Glover 397 (every quantity is 100), sandbox 710 (stale copy of the
  tracked Vintage Spirits), ARC Kelowna 632 (54 rare, still 0 changes since October).
- **Dead Barnet feeds** (0 quantity changes from 2026-10 to 2026-12-22, beer included): 329 Tumbleweeds, 393 Caddy
  Bay, 412 Riverside, 418 Liquor Warehouse Prince George, 458 Ridgeway, 488 Sidney (Dickens), 643 Athena. 29 Viti is
  dead too (a few rows only toggle to null).
- **Central City Bridgeview** (gulp `CCB`): the API now returns 404. **Edgemont**: newest product still 2024-12-02.
- **JAK's**: no own catalog (row in `docs/dropped-stores.md`). **Chateau Louis**: no online catalog.
- Not re-crawled this round: 540 City Cellars, 632 ARC Kelowna (stale on 2026-11-06), 415 Firefly (dead per round 3).

## Method

Local working dir: `audit/dusty-2026-12-22/` (gitignored).
- `score.py`: scores every saved catalog by discontinued expressions still in stock. John B ranks second among tracked
  stores by families hit. The word list also catches current bottles, so read the hits, never trust the count.
- `crawl.py <shop ids>`: crawls Barnet shops into `bn_raw/`. `show.py '<category regex>' <ids>` prints the stock.
- Liveness: diff `on_hand` against an older crawl, beer rows included. No beer movement in weeks = dead feed.
- Dusty signals: 1-2 bottles left, `DNR` ("do not reorder") name prefixes at John B, old names and age statements.
- Web searches for discontinued bottle names returned mostly US shops: low yield.

## Next leads

1. Second read of the round-5 stores marked "one read only", to see quantities move. (776 and 779 are proven live.)
2. Re-probe Barnet ids from 781 monthly (781 exists but is empty; 782-792 are 404 on 2026-12-22).
3. Other stores that left BottleCapps for an open platform, as Whistler and Alberni did: re-check the BLOCKED rows in
   `docs/dropped-stores.md`.
4. New Shopify / WooCommerce / gulp shops since the October sweep: not re-swept yet.
5. Locked Shopify stores (liquorvalet.ca, thatsthespirit.ca, imperialkingliquor.ca) answered 429 on 2026-12-22: retry
   later, one at a time.
6. Liquor Connect (AB) lists which stores stock a SKU: query discontinued SKUs, then keep stores with a live catalog.
