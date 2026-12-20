"use strict";
const { createAjaxCatalogAdapter } = require("../platforms/ajax_catalog");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Liquorano (Calgary, AB): ajax_catalog platform, `brandcard` flavour (cards carry the size; the quick view carries the
// code). The site footer says "Crown Cellars" (template copy); its catalog and prices are its own.
//
// Price = the card's `simple-price`. The store's Terms say "All prices ... include applicable taxes unless stated
// otherwise", so these may be tax-in (AB: 5% GST). Boilerplate, no cart check (not allowed), so the owner rule
// "ambiguous -> the number shown" applies: recorded as shown, not divided.
//
// Taxonomy (measured 2026-11-06, in stock): the whisky, scotch and rum pages are product TYPES (ctid 16 / 17 / 10:
// 134 / 78 / 75), gin is category 24 (21). Types are the umbrellas: whisky holds the Canadian rye staples, scotch holds
// the Irish and Indian pages too. `other` = the "spirits" parent (cid 11) minus the children, minus the four named
// groups, but with cid 61 (flavoured whisky) and 65 (Japanese whisky) left in: 23 in stock, 3 whisky (Nikka From The
// Barrel, Canadian Club Apple, Highwood Rye PET), the rest vodka / tequila (dropped by `isWrgName`). Liqueur (cid 29, 78 in
// stock) holds flavoured whiskies (Fireball, Sortilege, Southern Comfort) and Malibu among 70 liqueurs and is not
// scraped.
const HOST = "www.liquorano.ca";
const SPIRITS_PARENT = "11";
const SPIRITS_CHILDREN_EXCEPT_FLAVOURED_JAPANESE =
	"9,10,12,14,18,24,29,33,35,36,37,38,42,43,44,45,46,47,48,49,50,51,52,54,58,59,60,62,63,66,67,70,71,72,73,74,75,76,77,79";

function scan(include, exclude, keepName = null) {
	return createAjaxCatalogAdapter({ host: HOST, flavour: "brandcard", include, exclude, keepName });
}

// `other` is mostly vodka / tequila (20 of 23 on 2026-12-11): keep only names the shared classifier reads as W/R/G.
function isWrgName(name) {
	return barnetSpiritKind({ category_name: "", description: name }) !== null;
}

function createStore(defaultUa) {
	return {
		key: "liquorano",
		region: "AB",
		name: "Liquorano",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 300,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan([{ cid: "", ctid: 16 }]) },
			{ key: "scotch", label: "Scotch", _scan: scan([{ cid: "", ctid: 17 }]) },
			{ key: "rum", label: "Rum", _scan: scan([{ cid: "", ctid: 10 }]) },
			{ key: "gin", label: "Gin", _scan: scan([{ cid: "24", ctid: 0 }]) },
			{
				key: "other",
				label: "Other spirits",
				_scan: scan(
					[{ cid: SPIRITS_PARENT, ctid: 0 }],
					[
						{ cid: SPIRITS_CHILDREN_EXCEPT_FLAVOURED_JAPANESE, ctid: 0 },
						{ cid: "", ctid: 16 },
						{ cid: "", ctid: 17 },
						{ cid: "", ctid: 10 },
					],
					isWrgName,
				),
			},
		],
	};
}

module.exports = { createStore };
