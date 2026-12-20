"use strict";
const { createShopifyCollectionAdapter, fetchCollectionProductsJson } = require("../platforms/shopify_collection");

/*
 * Edmonton. Every product reads "available" (1,744 of 1,744, 2026-10-21) and stock never moves,
 * so in-stock is a weak claim; the catalog is edited (newest product 2026-10-14). Products carry
 * no product_type and no tags, and the store has NO gin collection at all (14 real gins sit in no
 * collection). So the kind of each product comes from the collections (whisky = whiskey-bourbon +
 * scotch-premium-spirits, rum = rum), and a product in none of the spirit / cooler / beer
 * collections falls back to a title WORD (gin, whisky, scotch, bourbon, rye, single malt, rum):
 * the only way to see the gins and the two whiskies the collections miss (Monkey Shoulder, Amrut).
 * Leaks of that fallback: two wines named after bourbon barrels and one rum RTD.
 *
 * Price: every price ends in .10 / .20 / .60 ... = the base price plus $0.10 per container, so the
 * shown number INCLUDES the container deposit (kept as shown). Savor theme, no tax wording in the
 * product page or cart HTML.
 */

const COLLECTIONS = {
	whisky: ["whiskey-bourbon", "scotch-premium-spirits"],
	rum: ["rum"],
	other: [
		"vodka", "tequila", "liqueur-brandy-cognac", "liqueur-mixes",
		"coolers", "craft-beer", "import-beer", "budget-beer", "ciders", "non-alcoholic",
	],
};

const TITLE_GIN_RE = /\bgin\b/i;
const TITLE_WHISKY_RE = /\b(whisk(e)?y|scotch|bourbon|rye|single malt)\b/i;
const TITLE_RUM_RE = /\brum\b/i;

function createStore(defaultUa) {
	let kindByHandle = null;

	const scan = createShopifyCollectionAdapter({
		useGlobalProductsJson: true,
		classify: (p) => {
			if (kindByHandle.has(p.handle)) return kindByHandle.get(p.handle);
			const title = String(p.title || "");
			if (TITLE_GIN_RE.test(title)) return "gin";
			if (TITLE_WHISKY_RE.test(title)) return "whisky";
			if (TITLE_RUM_RE.test(title)) return "rum";
			return "none";
		},
		skuFallback: "none",
	});

	return {
		key: "liquorbarrel",
		region: "AB",
		name: "Liquor Barrel",
		host: "liquorbarrel.ca",
		ua: defaultUa,
		async scanCategory(ctx, prev, rep) {
			if (kindByHandle === null) {
				const kinds = new Map();
				for (const kind of Object.keys(COLLECTIONS)) {
					for (const handle of COLLECTIONS[kind]) {
						const { products } = await fetchCollectionProductsJson(ctx, handle, { perPageDelayMs: 0, jsonPageLimit: 250 });
						for (const p of products) {
							if (!kinds.has(p.handle)) kinds.set(p.handle, kind);
						}
					}
				}
				kindByHandle = kinds;
			}
			return scan(ctx, prev, rep);
		},
		categories: [
			{ key: "whisky", label: "Whisky", kind: "whisky" },
			{ key: "rum",    label: "Rum",    kind: "rum"    },
			{ key: "gin",    label: "Gin",    kind: "gin"    },
		],
	};
}

module.exports = { createStore };
