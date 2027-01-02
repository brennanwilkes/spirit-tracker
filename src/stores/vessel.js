"use strict";

const { decodeHtml, cleanText, extractFirstImgUrl } = require("../utils/html");
const { normalizeBaseUrl, normalizeAbsUrl: _normUrl } = require("../utils/url");
const { normalizeShopifyProductUrl, extractShopifySkuFromImgPath } = require("../utils/shopify");

const normalizeAbsUrl = (raw) => _normUrl(raw, "https://vesselliquor.com/");

function makeVesselPageUrl(baseUrl, pageNum) {
	const u = new URL(normalizeBaseUrl(baseUrl));
	u.hash = "";
	if (pageNum <= 1) u.searchParams.delete("page");
	else u.searchParams.set("page", String(pageNum));
	u.search = u.searchParams.toString() ? `?${u.searchParams.toString()}` : "";
	return u.toString();
}

function vesselLooksInStock(block) {
	const s = String(block || "").toLowerCase();
	if (s.includes("sold out") || s.includes("sold-out") || s.includes("out of stock")) return false;
	if (/\bdata-available=["']false["']/.test(s)) return false;
	return true;
}

function vesselExtractPrice(block) {
	const s = String(block || "");

	const saleTags = [...s.matchAll(/<sale-price\b[^>]*>([\s\S]*?)<\/sale-price>/gi)];
	for (let i = saleTags.length - 1; i >= 0; i--) {
		const txt = cleanText(decodeHtml(saleTags[i][1] || ""));
		const m = txt.match(/\$\s*\d+(?:\.\d{2})?/);
		if (m) return m[0].replace(/\s+/g, "");
	}

	// Fallback: read price-list but ignore compare-at (crossed-out)
	const withoutCompare = s.replace(/<compare-at-price\b[^>]*>[\s\S]*?<\/compare-at-price>/gi, "");
	const pl = withoutCompare.match(/<price-list\b[^>]*>([\s\S]*?)<\/price-list>/i);
	if (pl) {
		const txt = cleanText(decodeHtml(pl[1] || ""));
		const all = [...txt.matchAll(/\$\s*\d+(?:\.\d{2})?/g)];
		if (all.length) return all[all.length - 1][0].replace(/\s+/g, "");
	}

	return "";
}


/** One bottle as we save it, from a card on the collection page or from Shopify's own product data. */
function vesselItem({ title, href, img, price, block }) {
	const name = cleanText(decodeHtml(title));
	if (!name) return null;
	// Prefer numeric filename SKU like 67424.jpg (works for 5-digit too)
	return { name, price, url: normalizeShopifyProductUrl(href, { keepVariant: true }), sku: extractShopifySkuFromImgPath(img, block), img };
}

function vesselCardToItem(block, base) {
	if (!vesselLooksInStock(block)) return null;

	const hrefM = block.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/i);
	if (!hrefM || !hrefM[1]) return null;

	let href = "";
	try {
		href = new URL(decodeHtml(hrefM[1]), base).toString();
	} catch {
		return null;
	}

	const titleM =
		block.match(/product-card__title[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i) ||
		block.match(/<img\b[^>]*\balt=["']([^"']+)["']/i);

	return vesselItem({ title: titleM ? titleM[1] : "", href, img: normalizeAbsUrl(extractFirstImgUrl(block, base)), price: vesselExtractPrice(block), block });
}

function parseProductsVessel(html, ctx) {
	const s = String(html || "");
	const base = `https://${(ctx && ctx.store && ctx.store.host) || "vesselliquor.com"}/`;

	const parts = s.split(/<product-card\b/i);
	if (parts.length <= 1) return [];

	const items = [];
	for (let i = 1; i < parts.length; i++) {
		const block = "<product-card" + parts[i];
		const it = vesselCardToItem(block, base);
		if (it) items.push(it);
	}

	const uniq = new Map();
	for (const it of items) uniq.set(it.url, it);
	return [...uniq.values()];
}

/** For tools/lib/kept_by_scraper.mjs. */
function vesselItemFromShopify(p, variant) {
	const img = p.images[0]?.src ?? "";
	return vesselItem({ title: p.title, href: `https://vesselliquor.com/products/${p.handle}`, img, price: `$${variant.price}`, block: img });
}

function createStore(defaultUa) {
	return {
		key: "vessel",
		itemFromShopify: vesselItemFromShopify,
		region: "BC",
		name: "Vessel Liquor",
		host: "vesselliquor.com",
		ua: defaultUa,

		parseProducts: parseProductsVessel,
		makePageUrl: makeVesselPageUrl, // Shopify ?page=N (preserves filter/sort params)

		categories: [
			{
				key: "whisky",
				label: "Whisky",
				startUrl: "https://vesselliquor.com/collections/whisky?sort_by=title-ascending&filter.v.availability=1",
				discoveryStartPage: 20,
				discoveryStep: 10,
			},
			{
				key: "rum-cane-spirit",
				label: "Rum / Cane Spirit",
				startUrl:
					"https://vesselliquor.com/collections/rum-cane-spirit?sort_by=title-ascending&filter.v.availability=1",
				discoveryStartPage: 20,
				discoveryStep: 10,
			},
			{
				key: "gin",
				label: "Gin",
				startUrl: "https://vesselliquor.com/collections/gin?sort_by=title-ascending&filter.v.availability=1",
				discoveryStartPage: 20,
				discoveryStep: 10,
			},
		],
	};
}

module.exports = { createStore, parseProductsVessel };
