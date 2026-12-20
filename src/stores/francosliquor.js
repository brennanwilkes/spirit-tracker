"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");
const { isNonSpiritName } = require("../utils/nonspirit_names");

/*
 * Kelowna. Nearly every spirit has product_type "Spirits", so the split reads the store's own
 * subtype tags from the whole catalog (5,963 products, 24 pages; 1,265 in stock): `Sp Sco`,
 * `Sp Rye`, `Sp Whiskey`, `Sp Ble Whi`, `Sp Iri Whi`, `Sp Jap Whi`, `Sp Ind Whi`, `BOURBON`;
 * `Sp Rum`; `Sp Gin`. The spirits collections (208 / 168 / 111) hold only 74 of the 90 in-stock
 * W/R/G products, so they are not used. Untagged gins (Drumshanbo, Travellers) are missed, and
 * a few whisky-tagged coolers leak (Canadian Club ginger ale): hide candidates.
 *
 * Price: Impulse theme; no tax wording in the product page or cart HTML, so the shown number is
 * used unadjusted.
 */

const WHISKY_TAG_RE = /^(sp rye|sp sco|sp whiskey|sp ble whi|sp iri whi|sp jap whi|sp ind whi|bourbon|whiskey|rye whisky)$/i;

function classify(p) {
	let whisky = false;
	let rum = false;
	let gin = false;
	for (const raw of p.tags) {
		const t = String(raw).trim();
		if (WHISKY_TAG_RE.test(t)) whisky = true;
		else if (/^sp rum$/i.test(t)) rum = true;
		else if (/^sp gin$/i.test(t)) gin = true;
	}
	if (gin) return "gin";
	if (rum) return "rum";
	if (whisky) return "whisky";
	return "none";
}

function createStore(defaultUa) {
	const scan = createShopifyCollectionAdapter({
		useGlobalProductsJson: true,
		classify,
		skuFallback: "none",
		allowProduct: (p) => !isNonSpiritName(p.title),
	});
	return {
		key: "francosliquor",
		region: "BC",
		name: "Franco's Liquor",
		host: "francosliquorstore.com",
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
