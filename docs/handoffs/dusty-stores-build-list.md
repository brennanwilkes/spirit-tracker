# Dusty-hunt stores: build list

Written 2026-12-24 for building the scrapers in the week of 2026-12-28. **29 stores on the add list, 30 adapters** (Econo's two branches price separately)**, nothing built yet.** Every feed below was read on 2026-12-22 to 24
unless a row says otherwise. How the stores were found, and everything that failed: `docs/dusty-store-hunt.md`. How to write an adapter:
`docs/writing-store-scrapers.md`. Counts are in-stock whisky / rum / gin listings and are approximate.

## Before you start

1. **One launch for all of them, linked first** (owner's rule: never silence alerts at a launch, so an unlinked bottle emails as new). Follow the launch
   steps in `STORE_ONBOARDING_PLAN.md`: staged copy, pre-link audit, hide list, then the apply.
2. **Prices are stored pre-tax.** The "Tax" notes say what was proven in a cart or on the store's page. "Unproven" means record the price shown; do not divide.
3. **Read these again before building them:** Liquor Lane, Econo (see their rows).
4. **Decide the flags** (`docs/handoffs/store-status-flags.md`): Imperial King goes in as "stock not confirmed". Liquor Lane and Econo may need it too.
5. Per store: adapter file, one line in `src/stores/index.js`, an entry and logo in `viz/app/stores.js`, `node tools/check_store_registry.mjs`, and take the
   store's row out of `docs/dropped-stores.md`.

## A. Barnet: configuration only (9 stores)

Use `createBarnetAdapter` with host `barnetnetwork.com` and `sortBy: "name_asc"`; copy `src/stores/drinks4less.js`. The adapter already takes the pre-tax `net_price`.
Group and sub-category names are case-sensitive. "Short codes" are real codes that lost their leading zeros, which the adapter handles.

| Store (region) | Shop id | View | Group: sub-categories to read (in stock) | Notes |
|---|---|---|---|---|
| **Sherbrooke**, Edmonton AB | 714 + 753 | [714](https://barnetnetwork.com/shop/714-353/products), [753](https://barnetnetwork.com/shop/753-364/products) | `SPIRITS`: every `WHISKY -- …` (~120), `RUM` 51, `GIN` 45 | **Relaunch, decided 2026-12-22. Ready:** both shops' stock moves (2026-12-24: 651 and 620 counts changed). One chain, old key `sherbrooke`, `locations` 714 then 753, lowest in-stock price (344 of 1,529 shared codes differ in price). Drop `NON ALCOHOLIC SPIRITS`, `MINIS`; check `MICKEYS` and `WARM FLOOR GIFT PACKS` by name. Its history resumes on the same codes |
| **Cask & Barrel**, West Kelowna BC | 779 | [link](https://barnetnetwork.com/shop/779-383/products) | `Spirits`: `Scotch` 89, `Rye-Whiskey` 93, `IRISH WHISKEY` 27, `Bourbon` 16, `Rum` 88, `Gin` 50, `new` 64 (mixed) | Best Barnet shelf: Pittyvaich 30, Glenfarclas 30, Redbreast 27. Classify `new` with `barnetSpiritKind` |
| **Cork & Barrel**, Oak Bay BC | 774 | [link](https://barnetnetwork.com/shop/774-378/products) | `SPIRITS`: `WHISKEY` 216, `RUM` 46, `GIN` 61 | Highland Park 25, Bunnahabhain 25, Blair Athol 23. A few codes end in a letter (`345734a`) |
| **Berezan Langley South**, Langley BC | 47 | [link](https://barnetnetwork.com/shop/47/products) | `Spirit`: `Spirit Scotch` 54, `Spirit Rye` 91, `Spirit Rum` 65, `Spirit Gin` 29 | BenRiach 1998, Benromach 21. The page shows prices with 15% tax, so ours will be lower: correct. Skip `SPIRIT MINI BOTTLES` |
| **Drinks 4 Less Cloverdale**, Surrey BC | 764 | [link](https://barnetnetwork.com/shop/764-372/products) | `SPIRITS`: `WHISKEY` 114, `RUM` 41, `GIN` 22 | Sister of the tracked `drinks4less` (763). They price about a third of shared codes differently (615 of 1,718), so by the owner's chain rule it is its own store |
| **Costless**, Prince George BC | 776 | [link](https://barnetnetwork.com/shop/776-379/products) | `LIQUOR`: `WHISKEY` 110, `SCOTCH` 30, `RUM` 81, `GIN` 43 | Balvenie 25. Names are cut at about 20 characters, so expect hand linking |
| **Broadway Int'l**, Vancouver BC | 739 | [link](https://barnetnetwork.com/shop/739-360/products) | `SPIRITS`: `WHISKY` 109, `SCOTCH` 3, `RUM` 42, `GIN` 50 | Yamazaki 12, Michel Couvreur. A few codes end in `s` |
| **Outpost Wine**, Fort McMurray AB | 759 | [link](https://shop.outpostwine.ca/products) | `SPIRITS`: `WHISKY` 27, `RUM` 5, `GIN` 5 | Own host `shop.outpostwine.ca`. Kilkerran 12, Balvenie 21. Small |
| **Big Ridge**, Surrey BC | 756 | [link](https://barnetnetwork.com/shop/756-367/products) | `LIQUOR`: `WHISKEY` 5, `SCOTCH` 3, `RYE` 2, `RUM` 2, `GIN` 4 | **Thinnest store here: about 16 bottles in stock of 318 listed.** Glenlivet 21 Archive $430. Many counts are 0, so check it is not a feed problem |

## B. WooCommerce: `createWooStoreApiAdapter` (8 stores)

API: `https://<host>/wp-json/wc/store/v1/products`.

| Store | View | Categories (id) | Codes | Tax and notes |
|---|---|---|---|---|
| **CSN Wine**, Calgary AB | [scotch](https://www.csnwine.com/product-category/spirit/scotch/) | Spirit 35 > Scotch 66, Blended 96, Bourbon 70, Rye 73, Irish 99, Whisky 103, Rum 69, Gin 72 | Real 6-digit codes | Unproven: its cart accepts nothing online. Some whisky sits under other categories (Aberfeldy 16 is in Liqueur) |
| **Liquor Lane**, Canmore AB | [shop](https://liquorlane.ca/shop/) | Scotch 125, Bourbon 534, Canadian 956, International 955, Rum 112, Gin 113 | Barcodes, 13 digits, some with 12 | Pre-tax (cart adds 5%). Blanton's Gold, Weller Antique 107. **Read again first:** nothing sold on 205 bottles in 30 hours |
| **Klassy**, Edmonton AB | [shop](https://klassyliquor.ca/shop/) | Spirits 406 > Whisky 414, Rum 410, Gin 408 | Mixed: 6-digit codes, barcodes, own codes (`ARH-179`) | Unproven: cart adds $0 tax. Signatory, Archives; vague titles |
| **All-Star**, Airdrie AB | [shop](https://all-starliquor.com/shop/) | **Do not filter by category:** the best bottles have none. Read all 880 and classify by name | Real 6-digit codes | Pre-tax (cart adds 5%). Fionia Cask 1 2009, Amrut Bagheera |
| **Econo North**, Edmonton AB | [shop](https://north.econoliquorshop.com/) | Spirits 151 > 166-172 (whisky), 160-163 (rum), 156 (gin) | Real 6-digit codes | **Tax-in** (page says "inc tax"): use `gstIncluded`. **Read again first:** no edits after 2026-10-28, everything in stock at a 9,999 limit |
| **Econo West**, Edmonton AB | [shop](https://west.econoliquorshop.com/) | Spirits 23 > Scotch 39, Rye 40, Rum 43, Gin 45 | Real 6-digit codes | Same tax and same doubt. A separate store: only 236 of 1,417 shared codes cost the same as at North |
| **King Liquor**, Fort Saskatchewan and Blackfalds AB (2 stores) | [Fort Sask](https://fortsaska.kingliquor.ca/shop/), [Blackfalds](https://blackfalds.kingliquor.ca/shop/) | Ids in the notes column; the two shops use different ids | **Pre-tax** (cart adds GST 5% and the deposit, 2026-12-24) | **Works with the tracker's own requests** (Node `fetch` with the default user agent, tested 2026-12-24). It only refuses `curl` posing as Chrome, so test it with plain `curl`. **Stock is real:** in two days Fort Sask had 94 of 2,424 sell out and 537 counts change, Blackfalds 7 of 528 and 23. No count went UP and nothing new came in, so check once more that deliveries reach the site. Category ids (a word before the dashes): Fort Sask 68 Canadian, 67 American, 71 blended, 72 single malt, 69 Irish, 70 other, 55 gin, 61-64 rum; Blackfalds 72 Canadian, 71 American, 75 blended, 76 single malt, 73 Irish, 59 gin, 65-68 rum. Every whisky, rum and gin row has a 6-digit Alberta code. Filter `stock_status=instock`: Blackfalds lists ~8,000 sold-out rows |

## C. Shopify and Wix (3 stores)

| Store | View | How | Notes |
|---|---|---|---|
| **Sandy Lane**, Edmonton AB | [all](https://sandylaneliquor.ca/collections/all) | `createShopifyCollectionAdapter`, `useGlobalProductsJson`; types `WHISKY …`, rum, gin | Canadian Club 45 and 41. 621 of 1,779 rows have no code: 620 are fee rows, skip types `Product Fee` and `mw_hidden_cart_fee`. The rest are real codes. Tax unproven |
| **Imperial King**, Edmonton + Spruce Grove AB | [whisky](https://imperialkingliquor.ca/collections/whisky) | Same adapter, type `Whisky` (35 rows) | **"Stock not confirmed".** No codes at all, so all 35 need hand linking. It blocked our home connection after a cart test; test from CI. Tax unproven |
| **Jimmy's**, Grande Prairie AB | [CC 41](https://www.jimmysliquor.ca/product-page/canadian-club-41-years-old) | `src/platforms/wix.js` | Canadian Club 41 $250. About 177 whisky / rum / gin in October, mostly mainstream. Tax unproven |

## D. New code needed (10 stores)

Two small platform modules cover four of these; the other six are one-offs.

| Store | View | Feed | Codes, tax, notes |
|---|---|---|---|
| **Cellar Door**, Canmore AB | [scotch](https://shop.cellardoorwine.ca/spirits/scotch/) | **Lightspeed C:** `/spirits/page1.html?format=json&limit=100` (48 rows); a product's `?format=json` gives `stock.level` | Real code in `sku` (Kilkerran 12 = `784271`). Best small indie shelf: Signatory, Cadenhead, North Star. Tax unproven |
| **Highlands**, Edmonton AB | [spirits](https://highlands-liquor.shoplightspeed.com/spirits/) | **Lightspeed C**, same calls (58 rows) | Here the real code is in `code`, and `sku` is the barcode. Live: Kilkerran 12 went from 3 to 2 left in a day. Tax unproven |
| **Vinestone**, Cochrane AB | [products](https://vinestonewine.company.site/products) | **Ecwid:** `/sitemap.xml` (222 addresses), then the JSON-LD on each page | Pre-tax (`valueAddedTaxIncluded: false`). `sku` is internal; use `gtin12`. Kilkerran Batch 14, Càrn Mòr |
| **Mixed Culture**, Canmore AB | [products](https://mixedculturebeershop.com/products/) | **Ecwid**, store 112671015; sitemap has 4,738 addresses, so list by category rather than page by page | Blanton's, Kilkerran 12. Read `valueAddedTaxIncluded` for the tax |
| **Ucluelet**, Ucluelet BC | [spirits](https://uclueletliquorstore.ca/shop/spirits/) | One file, `/lch-assets/data.js?v=…`: `window.CATALOG=[[slug,name,size,type,origin,isBC,style,price,?,low,code,img,dept]]` | **Take the `?v=` address from the page:** the bare file is cached for years. Only in-stock rows are listed. Real codes; pre-tax (sister shop equals Barnet `net_price`). Whisky 73, Rum 38, Gin 39. Caperdonich 25. Whistler and Alberni use the same file but set their own prices |
| **Liquor On The Rocks**, Grande Prairie AB | [hard to find](https://liquorontherocks.ca/shop/hard-to-find-bottles) | JSON-LD on `/p/<slug>`; `/sitemap.xml` lists about 1,500 | Pre-tax (page: "GST added at checkout"). No codes. Look for category pages with an `ItemList` to avoid 1,500 requests. Bowmore 25 |
| **GP Liquor Warehouse**, Grande Prairie AB | [store](https://gp-liquor-warehouse.buzzbasket.ca/) | BuzzBasket: JSON-LD on `/products/<slug>`; `/sitemap-products.xml` mixes all shops, 2,001 are this one | No codes. `/api/` is disallowed in robots.txt. Tax unproven. Craigellachie 17, Aberfeldy 21 |
| **Cougar Ridge**, Calgary AB | [store](https://www.cougarridgeliquor.com/) | Square: `https://cdn5.editmysite.com/app/store/api/v28/editor/users/153502084/sites/903621954123537164/products?page=N&per_page=200&visibilities[]=visible` (10 pages) | `badges.out_of_stock`, `inventory.total`, `price.low`. Ignore `…with_modifiers`: that adds the deposit. No codes in the list. Tax unproven. Blanton's |
| **Metro Vino**, Calgary AB | [whisky](https://shop.metrovino.com/product-theme/spirits-liqueur/whisky/) | Plain HTML: `div.product[data-id][data-name]`, `.saleprice` | Strong indie shelf: Cadenhead, James Eadie, Signatory. **Stock is filled in later by script** (`data-product-availability`): find that call first. Tax unproven |
| **The Wine Shop**, Calgary AB | [whisky](https://thewineshopyyc.cornervine.com/home/wine/listwines/?available_only=1&search=1&product_category_id=36) | Cornervine: plain HTML, `available_only=1`; Whisky 36, other ids in the menu | Live: spirits went from 204 to 197 in two days. Whisky ~62, Rum 16, Gin 15. No codes. Kilkerran 12, Longrow |

## Suggested order

1. **Sherbrooke.** Decided, proven, and it brings back an old store's history.
2. **The other eight Barnet shops**, all configuration.
3. **WooCommerce, Sandy Lane and Jimmy's**, on existing adapters.
4. **Ucluelet**, then **Lightspeed** (Cellar Door, Highlands) and **Ecwid** (Vinestone, Mixed Culture).
5. **The one-offs**, Metro Vino first for its shelf.
6. **Imperial King** last, once its flag exists.

**Not on this list, checked and rejected:** `docs/dropped-stores.md`. Country Garden (Camrose) is wanted but has no list to read.
