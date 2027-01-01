"use strict";

const { bottleFacts, parseSizeField } = require("./bottle_facts");
const { normalizeCspc } = require("./sku");

/**
 * Normalize a Shopify product URL.
 * - Strips hash and all query params (optionally keeps "variant").
 * - Optionally converts /collections/<coll>/products/<handle> → /products/<handle>.
 * - Strips trailing path slashes.
 */
function normalizeShopifyProductUrl(rawUrl, opts) {
	const keepVariant = opts?.keepVariant === true;
	const collectionsToProducts = opts?.collectionsToProducts === true;
	try {
		const u = new URL(String(rawUrl || ""));
		u.hash = "";
		const keep = keepVariant ? new Set(["variant"]) : new Set();
		for (const k of [...u.searchParams.keys()]) {
			if (!keep.has(k)) u.searchParams.delete(k);
		}
		if ([...u.searchParams.keys()].length === 0) u.search = "";
		if (collectionsToProducts) {
			const m = u.pathname.match(/^\/collections\/[^/]+\/products\/([^/]+)\/?$/i);
			if (m) u.pathname = `/products/${m[1]}`;
		}
		if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
		return u.toString();
	} catch {
		return String(rawUrl || "");
	}
}

/**
 * Convert a Shopify integer "cents" price (from product.js / Storefront API) to "$X.XX".
 */
function shopifyPriceFromCents(cents) {
	const n = Number(cents);
	if (!Number.isFinite(n)) return "";
	return `$${(n / 100).toFixed(2)}`;
}

/**
 * Extract a SKU from a Shopify product image URL.
 * Tries: 6-digit CSPC, then id:<num> from filename, then CDN path.
 * Optionally pass the containing HTML block as second arg to search CDN paths within it.
 */
function extractShopifySkuFromImgPath(imgUrl, block) {
	const cspc = normalizeCspc(String(imgUrl || "")) || "";
	if (cspc) return cspc;
	try {
		const u = new URL(String(imgUrl || ""));
		const m = u.pathname.match(/\/(\d{1,11})\.(?:jpe?g|png|webp|gif)$/i);
		if (m && m[1]) return `id:${m[1]}`;
	} catch {}
	if (block) {
		const s = String(block);
		const m2 = s.match(/\/cdn\/shop\/(?:products|files)\/(\d{1,11})\.(?:jpe?g|png|webp|gif)/i);
		if (m2 && m2[1]) return `id:${m2[1]}`;
	}
	return "";
}

/**
 * Pick the best in-stock variant from a Shopify products.json / product.js variants array.
 * Returns first with available===true, or the first variant as fallback.
 */
function pickShopifyInStockVariant(variants) {
	const vs = Array.isArray(variants) ? variants : [];
	return vs.find((v) => v && v.available === true) || vs[0] || null;
}

/**
 * POST a GraphQL query to a custom Shopify-style GQL endpoint.
 * Used by stores (tudor, legacyliquor) that share this pattern.
 */
async function shopifyGqlPost(ctx, endpoint, label, query, variables) {
	return ctx.http.fetchJsonWithRetry(endpoint, label, ctx.store.ua, {
		method: "POST",
		headers: {
			Accept: "application/json",
			"content-type": "application/json",
			Origin: `https://${ctx.store.host}`,
			Referer: `https://${ctx.store.host}/`,
		},
		body: JSON.stringify({ query, variables }),
	});
}

/**
 * Size and strength of a products.json row. The public feed has no field for either: shops put them in the variant title or in tags
 * ("750ml", "size:750", "[VOLUME]750 ml", "abv 46%"). Tags that name two sizes mean a page with several bottles, so they say nothing.
 */
function shopifyFacts(p, variant) {
	const tags = Array.isArray(p.tags) ? p.tags : String(p.tags ?? "").split(",");
	const sizes = new Set();
	const abvs = new Set();
	for (const tag of tags) {
		const t = tag.trim();
		const sized = /^(?:\[volume\]|(?:size|volume)\s*:)\s*(.+)$/i.exec(t)?.[1] ?? (/^[\d.]+\s*(?:ml|l)$/i.test(t) ? t : "");
		const ml = parseSizeField(sized);
		if (ml !== null) sizes.add(ml);
		const strength = /^(?:abv\s*:?\s*(\d[\d.]*)\s*%?|(\d[\d.]*)\s*%\s*abv)$/i.exec(t);
		if (strength) abvs.add(strength[1] ?? strength[2]);
	}
	return bottleFacts({
		size: parseSizeField(variant?.title) ?? (sizes.size === 1 ? [...sizes][0] : ""),
		abv: abvs.size === 1 ? [...abvs][0] : "",
		upc: variant?.barcode,
		text: p.body_html ?? p.description,
	});
}

module.exports = {
	shopifyFacts,
	normalizeShopifyProductUrl,
	shopifyPriceFromCents,
	extractShopifySkuFromImgPath,
	pickShopifyInStockVariant,
	shopifyGqlPost,
};
