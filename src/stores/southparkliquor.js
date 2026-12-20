"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");
const { isNonSpiritName } = require("../utils/nonspirit_names");

/*
 * Stony Plain. The `whisky` collection (250) leaves out every scotch (151 of the 400 whisky
 * products), so the split reads product_type from the whole catalog (3,731 products, 15 pages):
 * Single Malt Scotch, Blended Scotch, American / Canadian / Irish Whiskey, Japanese Whisky; Light /
 * Dark / White / Flavoured Rum; Gin. The type sets match the union of the seven per-type
 * collections (401 vs 400, 2026-10-21). Liqueur-typed rows are not captured.
 *
 * The one case-of-6 pre-order row (tag "Pre-Order: Pre-Order") prices a whole case, so it is skipped.
 * Container deposit is a tag (`Bottle Deposit: 0.10`), not a separate row.
 *
 * Price: Local theme; the cart prints "Taxes and shipping calculated at checkout", so prices are
 * pre-tax.
 */

const WHISKY_TYPE_RE = /whisk|scotch|bourbon|\brye\b/i;
const RUM_TYPE_RE = /\brum\b/i;
const GIN_TYPE_RE = /^gin$/i;

function classify(p) {
	const type = String(p.product_type || "").trim();
	if (/liqueur/i.test(type)) return "none";
	if (WHISKY_TYPE_RE.test(type)) return "whisky";
	if (RUM_TYPE_RE.test(type)) return "rum";
	if (GIN_TYPE_RE.test(type)) return "gin";
	return "none";
}

function createStore(defaultUa) {
	const scan = createShopifyCollectionAdapter({
		useGlobalProductsJson: true,
		classify,
		skuFallback: "none",
		allowProduct: (p) => !p.tags.includes("Pre-Order: Pre-Order") && !isNonSpiritName(p.title),
	});
	return {
		key: "southparkliquor",
		region: "AB",
		name: "South Park Liquor",
		host: "spliquor.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", kind: "whisky" },
			{ key: "rum",    label: "Rum",    kind: "rum"    },
			{ key: "gin",    label: "Gin",    kind: "gin"    },
		],
	};
}

module.exports = { createStore };
