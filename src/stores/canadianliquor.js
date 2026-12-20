"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

// Case listings price the full case (typically 6 bottles) under the single
// bottle's code, which would skew cross-store price comparisons. Most carry the
// "case sale only product" tag; ~50 are only marked by a "(Case of N)" title.
const CASE_TITLE_RE = /\(\s*case of \d+\s*\)/i;
function isNotCaseOnly(p) {
	const tags = Array.isArray(p?.tags) ? p.tags : [];
	return !tags.includes("case sale only product") && !CASE_TITLE_RE.test(String(p?.title || ""));
}

function createStore(defaultUa) {
	const scan = (handle) => createShopifyCollectionAdapter({
		collectionHandle: handle,
		skuFallback: "none",
		allowProduct: isNotCaseOnly,
	});
	return {
		key: "canadianliquor",
		region: "AB",
		name: "Canadian Liquor Store",
		host: "www.canadianliquorstore.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky") },
			{ key: "rum",    label: "Rum",    _scan: scan("rum")    },
			{ key: "gin",    label: "Gin",    _scan: scan("gin")    },
		],
	};
}

module.exports = { createStore };
