# Stores outside BC and Alberta: add / hold / drop

Province hunt of 2026-12-23. Companion to [other-provinces-plan.md](other-provinces-plan.md), which covers how to build them. Nothing is built.
LCBO, SAQ, ANBL, NLC and PEI Liquor are already decided; this file covers everything else. Updated 2026-12-24.
Evidence, full bottle lists and product links: `audit/province_hunt/*/REPORT.md` and `stores.tsv` (local). "In stock" = distinct whisky + rum + gin, approximate.

## Add

| Store | In stock | Why | Price basis | Codes | Adapter, requests per scrape |
|---|--:|---|---|---|---|
| Big Bear Liquor, Whitehorse YT · https://bigbearliquor.ca/clickncollect/list | 745 | About a dozen dusties: Balvenie Tun 1509 Batch 1, Bowmore 23 Port, Bowmore Vaults No.1, Fire & Cane | Before tax and deposit | Real BC/AB codes (789 of 791 agree) | New: Barnet kiosk, ~4 |
| Bishop's Cellar, Halifax NS · https://bishopscellar.com/product_cat/spirits/ | 53 | Sold out: Kilkerran 8 CS, 12, 16, Springbank 100 Proof, Longrow | 14% HST and deposit IN (cart-proven) | Shop-only | Woo, 2 |
| Urban Cellars, Swift Current SK · https://urbancellarsliquor.com/products | 284 | Glenkinchie 27, Clynelish, Roseisle, Mortlach; sold out Little Book 2020, CC 44 | Before tax (cart-proven) | UPC | Ecwid, like `abasand.js`, ~35 |
| Urban Cellars, Moose Jaw SK · https://moosejawliquor.com | 215 | Jameson Cooper's Croze, Scapa Skiren | Before tax and deposit (cart-proven) | SK codes | Woo, ~8. Sold-out items are priced $99,999: ignore that price. The feed can repeat items: dedupe by id |
| Avalon, Saskatoon SK · https://avalonliquor.ca | 138 | GlenAllachie 10 Cask Strength | Before tax (cart-proven) | SK codes | Woo, ~7 |
| Yorkton Liquor Store SK · https://yorktonliquor.ca | 116 | Count; Glenfiddich Project XX | Before tax and deposit (cart-proven) | SK codes | Woo, 4 |
| Costcan (Saskatoon, Regina, Watrous) SK · https://sk-shop.costcan.ca/menu/saskatoon-costcan-liquor/categories/spirits/whisky/ | 139 | Count | Before tax (cart-proven) | Not recorded | New: Blaze, ~10. Read `discount_price`: some items also carry a price 20% above it |
| Four Seasons, Regina SK · https://shop.4seasonspalace.com/products | 62 | Clears the ~50 bar, all mainstream, cheap to run | Before tax and deposit (cart-proven) | SK codes | `barnet_network.js`, ~17 |
| Willow Park, SK (three locations) · https://willowparkwines-sk.com | 200+ | Bowmore 22 Aston Martin $974.99; sold out Blanton's $119.99, Glenfarclas 21, Glengoyne 21, Alberta Premium Cask Strength | Deposit separate; tax unknown | Real BC/AB codes (325 agree, 0 conflicts) | Shopify, ~8. Read from CI: refuses our home connection |
| Saskatoon Co-op SK · https://shopliquoryxe.ca | ~400 | Caribou Crossing, three Michter's, limited Ardbegs, Balvenie Week of Peat | Before tax and deposit (its tags) | SK codes | Shopify. 98% shows in stock: check the flag is real before building |
| Liquor Marts, Manitoba (government) · https://www.liquormarts.ca/category-type/spirits | 1,398 spirits of all kinds | Government chain, "Premium Spirit Release" bottles. **Likely add:** only page 1 read | Before tax and deposit (site says so) | UPC on product pages | New, 24 |
| Liquid Assets, Halifax airport NS · https://lqans.com | ~45 | Glen Breton 18 and 21; nearly all made in Nova Scotia (added 2026-12-24) | Before tax (proven) | Shop-only | Shopify, 2 |

**Saskatchewan tax:** 10% liquor tax + 5% GST, both on the pre-tax price, so a tax-in price = price x 1.15. For a shop marked unknown, record the price shown; a filled cart would settle it.

**SK codes are not BC/AB codes** (Willow Park is the one exception). Never use them as SKUs: see section 4.3 of the plan.

## On hold

- **Rayzr's Cellar, Yorkton SK** · https://rayzrscellar.ca/Spirits-12/ : 137 in stock, UPC codes, price basis unknown. Would need a new Nitrosell adapter (~14 + ~240 pages a scrape).
  Its stock looks frozen: 5 of 5 pages archived on 2026-08-10 show the same quantity and price today, while 4 of 6 from April to July had changed. Small sample.
  **Re-check from 2026-12-29:** read ~45 quantities again and compare with `audit/province_hunt/read_sk/rayzrs.json` (2026-12-23). Add if they moved, drop if none did.

## Distillery shops: being read

Owner, 2026-12-24: limited and special releases are exactly what we want, so the old "own range, not a retailer" rule no longer decides it alone. 24 shops were opened (biggest: Patent 5 MB ~20,
Dunrobin ON ~16, Last Straw ON ~12 with cask strength rye and Macaloney and Saanich bottlings). 44 Shopify ones (Still Waters, Lucky Bastard, Kinsip, Cirka, Ironworks, Caldera and others) need
the CI reader: `source_access.yaml` with `read=true`, `only=distilleries`.

## Refused us from CI and the VPN: re-check about 2027-03

NSLC (NS government) https://www.mynslc.com · Harvest https://harvestbeerwinespirits.com · Rockhead https://www.rockhead.ca · Westside https://www.westsidebeerwinespirits.com ·
Happy Hour https://www.happyhourspirits.com (Pilot Butte SK). Cristall https://www.cristallwinemerchants.com has a broken security certificate. Re-run `source_access.yaml` to check.

## Drop

Duty-free shops are out: travellers only, no duty or tax, so prices would skew comparisons (2026-12-23).

Rows with evidence: `docs/dropped-stores.md`, "Province hunt rejects".

## How complete this is

- **Saskatchewan:** all 660 permits on the official list have a verdict on file. The 335 that had no web search were each searched once on 2026-12-24: no bottle list found.
- **Manitoba:** only Liquor Marts and rural vendors may sell whisky, rum or gin. 128 vendors listed, no catalogue found. The vendor sites with a known address were crawled 2026-12-23.
- **Yukon:** no licensee list. Wolf's Den (five brands, placeholder prices) and Whiskey Jacks (no list) were opened and dropped.
- **Nova Scotia (weakest coverage):** the official list of ~65 agency stores sits on a site that refuses us. 28 were named from older sources and seven searched by name: no bottle list.
  775 shop, food and lodging sites were tried by home page and 553 opened: no bottle list seen. Not opened: https://wfm2go-1.localline.ca (Wolfville, has an NSLC permit).
- **Crawl, 2026-12-23:** 1,081 more liquor, wine, hotel and general-store sites outside Saskatchewan were tried and 761 opened: no new store. Ontario and Quebec cover only shops tagged
  as liquor sellers. It read up to 8 pages a site and ran no JavaScript, so a shop whose list loads by script could be missed. Data: `audit/province_hunt/crawl/`.
- **Final check, done 2026-12-23** (`audit/province_hunt/final_pass/REPORT.md`): all shops then on the add list opened again. No new store. Most likely place for a missed one: the shops that refuse us, and Nova Scotia agencies.
- **Distilleries:** ~200 sites tried from map data, 47 unread (Shopify limit; 44 of them are queued for the CI reader). None is a general retailer on what was read.
- **Hidden browser, 2026-12-24:** 588 sites whose lists might load by script. All were tried; 19 showed a block page and were left. It found two shops the crawl had missed, both dropped: Lou's Off Sale (~30 mainstream bottles) and Fox Liquor Cellars (a flyer). The rest with whisky names are bars, clubs, brand and review sites.
