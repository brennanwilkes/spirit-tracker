"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { isNonSpiritName } = require("../utils/nonspirit_names");

// LightHouse Bay Liquor (Sechelt, BC) — Barnet shop 752 on its own host. The web-sales switch is off for the whole
// shop (`available_for_sale` false on every row, checked 2026-11-06) while `on_hand` moves daily, so in stock is
// `on_hand > 0` (`onHandOnly`; owner ruling 2026-11-06). Taxonomy is the plain-word one (group "Spirits", category
// "Whisky & Whiskey" / "Rum" / "Gin"), not the BCL-style SCOTCH / BOURBON split of Beacon Landing. Crawls can repeat
// ids across pages; rows are keyed by url so duplicates collapse. Price = net_price (pre-tax), as at the other Barnet shops.
const HOST = "shop.lighthouseliquor.ca";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc", onHandOnly: true, allowItem: (p) => !isNonSpiritName(p.description) });
	const cat = (key, label, sub) => ({
		key,
		label,
		startUrl: `https://${HOST}/products?category=${encodeURIComponent(GROUP)}&sub_category=${encodeURIComponent(sub)}`,
		_scan: scan(sub),
	});

	return {
		key: "lighthousebay",
		region: "BC",
		name: "LightHouse Bay Liquor",
		host: HOST,
		shopId: "752",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whisky", "Whisky & Whiskey", "Whisky & Whiskey"),
			cat("rum", "Rum", "Rum"),
			cat("gin", "Gin", "Gin"),
		],
	};
}

module.exports = { createStore };
