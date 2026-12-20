"use strict";
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { createShopifyCollectionAdapter, fetchCollectionProductsJson } = require("../platforms/shopify_collection");

/*
 * Calgary (legacyliquor.ca). NOT the BC `legacyliquor` store. Products carry no product_type and no
 * tags (only NODISCOUNT), and the style collections overlap heavily (scotch holds 110 of the 138
 * single malts, `rum` holds the per-style rums), so the kind of each product comes from the
 * UNION of the style collections, fetched first, and the platform then scans the whole catalog
 * (1,968 products, 8 pages) in global mode. `rare` (Rare & Limited) is counted as whisky: it
 * holds 5 real whiskies found nowhere else (Elijah Craig Barrel Proof, Pikesville, Penelope) but
 * also tequila and cognac (Clase Azul, Hennessy, Remy), which are hide candidates.
 * Missed: a handful of gins / rums that only the Spirits & Liqueur collection holds (Gordon's,
 * Gordon's Pink, Bombay Presse, Angostura 7), which have no per-style collection.
 *
 * Price: the product page reads "Shipping calculated at checkout. + tax + depsoit", so prices are
 * pre-tax and exclude the container deposit.
 */

const COLLECTIONS = {
	whisky: [
		"scotch", "single-malt-1", "blended-1", "bourbon", "american-whiskey", "canadian-whiskey",
		"irish-whiskey", "japanese-whiskey", "indian-whiskey", "whiskey", "flavoured-whiskey",
		"american-flavored-whiskey", "rare",
	],
	rum: ["rum", "aged-rum", "amber-rum", "dark-rum", "white-rum", "spiced-rum", "flavoured-rum"],
	gin: ["gin", "flavoured-gin"],
};

function createStore(defaultUa) {
	let kindByHandle = null;

	const scan = createShopifyCollectionAdapter({
		useGlobalProductsJson: true,
		classify: (p) => (kindByHandle.has(p.handle) ? kindByHandle.get(p.handle) : "none"),
		skuFallback: "none",
		allowProduct: (p) => !isNonSpiritName(p.title),
	});

	return {
		key: "legacyliquorab",
		region: "AB",
		name: "Legacy Liquor AB",
		host: "legacyliquor.ca",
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
