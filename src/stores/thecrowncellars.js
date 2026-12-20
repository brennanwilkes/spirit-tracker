"use strict";
const { createAjaxCatalogAdapter } = require("../platforms/ajax_catalog");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// The Crown Cellars (Calgary, AB): ajax_catalog platform (src/platforms/ajax_catalog.js carries the endpoint, sku and
// name-size rules). Platina Liquor (platinaliquor.com) is a duplicate of this backend (same pids, 0 price
// differences, in-stock sets equal on 2026-11-06) and is deliberately not a store. Product images are served from
// platinaliquor.com.
//
// Price = the listing's `<ins>` number (CA$, the current price: JSON-LD / og meta carry the REGULAR price, so they
// read high on sale rows). Pre-tax by the store's own Terms ("Applicable taxes ... will be displayed during
// checkout", "sale prices do not necessarily include applicable taxes"). On sale rows listing, quick view, page and
// the cart button's data-price all agree (33 of 33 sampled). A product page once showed a promo the listing and quick
// view did not (Redbreast 18, pid 8240, 2026-11-06: page 279.99 struck from 323.99, data-promo 279.99, while listing,
// quick view, JSON-LD and og said 323.99; hours later the page also read 323.99, data-promo 0). 1 of ~200 pages seen;
// the listing number is what is recorded.
// In stock = no `out-of-stock` badge. The quick view's "N in stock" disagrees with the badge both ways (about 25% of
// badge-free rows read 0 while the page says in stock + Add to Cart; 4 of 40 badged rows read 1-2): the badge is the
// storefront's own flag, so it is the signal.
//
// Taxonomy (categories are cid lists; page = the store's own category page; live counts from the 2026-11-06 staged scrape):
//   scotch  cid 65,67,68,155 (903)    whisky  26 country / style cids (888)    gin  cid 23 (245)
//   rum     cid 95-100,122, the rum sub-categories (473). Rum is also a product TYPE (ctid 7, 340 in stock) but that
//           type misses 134 rums that only sit in a sub-category, so the type is not used
//   other   the "spirit" parent (cid 21) minus every child list except `mickey` (61, 375 ml bottles of everything)
//           and `other` (114): the parent's own leaf holds ~100 unfiled products, among them real whisky and rum
//           (Angel's Envy Cask Strength, Rum Sponge Caroni 1998, Kaiyo Mizunara). 304 live, ~30 whisky / rum / gin,
//           the rest vodka / tequila / grappa / baijiu (dropped by `isWrgName`). Costs 385 pages (~170 s) per run; drop
//           this category to save them. Rums mis-filed under liqueur (47) or tequila anejo (107) stay uncaptured.
// Cost: 597 pages per run (212 for the four named categories), ~0.43 s each with `hostIntervalMs` 150 (the host took
// 450 sequential requests at 4.5/s with no 429). First run adds ~2,800 quick views: 20 min total; later runs ~4.5 min.
const HOST = "www.thecrowncellars.com";
const PARENT_SPIRIT = "21";
const SPIRIT_CHILDREN_EXCEPT_MICKEY_OTHER =
	"113,115,116,47,23,112,110,89,88,109,90,91,92,93,94,95,96,97,98,99,100,105,106,107,108,119,122,144,145,151,154,159";

function scan(include, exclude, keepName = null) {
	return createAjaxCatalogAdapter({ host: HOST, flavour: "crown", include, exclude, keepName });
}

// `other` is ~80% vodka / tequila / soju / moonshine (249 of 304 on 2026-12-11): keep only names the shared classifier
// reads as whisky / rum / gin.
function isWrgName(name) {
	return barnetSpiritKind({ category_name: "", description: name }) !== null;
}

function createStore(defaultUa) {
	return {
		key: "thecrowncellars",
		region: "AB",
		name: "The Crown Cellars",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 150,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "scotch", label: "Scotch", _scan: scan([{ cid: "65,67,68,155", ctid: 0 }]) },
			{
				key: "whisky",
				label: "Whisky",
				_scan: scan([{ cid: "66,48,41,60,111,72,73,77,79,82,86,118,124,125,127,136,137,139,140,142,147,149,150,152,158,160", ctid: 0 }]),
			},
			{ key: "rum", label: "Rum", _scan: scan([{ cid: "95,96,97,98,99,100,122", ctid: 0 }]) },
			{ key: "gin", label: "Gin", _scan: scan([{ cid: "23", ctid: 0 }]) },
			{
				key: "other",
				label: "Other spirits",
				_scan: scan([{ cid: PARENT_SPIRIT, ctid: 0 }], [{ cid: SPIRIT_CHILDREN_EXCEPT_MICKEY_OTHER, ctid: 0 }], isWrgName),
			},
		],
	};
}

module.exports = { createStore };
