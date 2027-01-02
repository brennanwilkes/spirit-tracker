// Would the store's own scraper keep these Shopify products, and as what? Runs the real scraper on them: its requests are answered with these products
// only, and what it finds is handed back instead of saved. So the fast lane cannot save what the scan a moment later would take out again.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createStores } = require("../../src/stores");
const { buildCategoryContext, discoverAndScanCategory } = require("../../src/tracker/category_scan");
const { readDb } = require("../../src/tracker/db");
const { resolveShopifyProductSku, priceFromShopifyDollarsStr } = require("../../src/platforms/shopify_collection");
const { normalizeShopifyProductUrl, pickShopifyInStockVariant } = require("../../src/utils/shopify");
const { removeGst } = require("../../src/utils/price");
const { sanitizeName } = require("../../src/utils/text");

/** The Storefront API's product as /products.json gives it, plus its collections. Same fields as PRODUCT in spirit-tracker-api src/drops/product.ts. */
export function fromStorefront(p) {
	return {
		id: Number(p.id.split("/").pop()),
		handle: p.handle,
		title: p.title,
		body_html: p.descriptionHtml,
		vendor: p.vendor,
		product_type: p.productType,
		tags: p.tags,
		images: p.images.nodes.map((i) => ({ src: i.url })),
		variants: p.variants.nodes.map((v) => ({ title: v.title, option1: v.title, sku: v.sku, available: v.availableForSale, price: Number(v.price.amount).toFixed(2) })),
		collections: p.collections.nodes.map((c) => c.handle),
	};
}

function answers(products) {
	const unanswered = [];
	const json = async (url) => {
		const u = new URL(url);
		const limit = Number(u.searchParams.get("limit"));
		const page = (rows) => rows.slice((Number(u.searchParams.get("page") ?? 1) - 1) * limit, Number(u.searchParams.get("page") ?? 1) * limit);
		const shelf = u.pathname.match(/^\/collections\/([^/]+)\/products\.json$/)?.[1];
		if (shelf !== undefined) return { json: { products: page(products.filter((p) => p.collections.includes(shelf))) } };
		if (u.pathname === "/products.json") return { json: { products: page(products) } };
		if (u.pathname === "/collections.json") return { json: { collections: page([...new Set(products.flatMap((p) => p.collections))].map((handle) => ({ handle }))) } };
		return refuse(url);
	};
	const refuse = async (url) => {
		unanswered.push(url);
		throw new Error(`not asked for one bottle: ${url}`);
	};
	return { unanswered, http: { fetchJsonWithRetry: json, fetchTextWithRetry: refuse, fetchWithRetry: refuse, inflightStr: () => "" } };
}

const quiet = { ok() {}, warn() {}, info() {}, dim: (s) => s, color: (s) => s };

/**
 * products: from fromStorefront, each with a variant for sale. Returns { kept: Map handle -> [{ cat, dbFile, item }], unsure: Set of handles }.
 * In neither = the scraper does not keep it.
 */
export async function keptByScraper(key, products, dbDir) {
	const store = createStores({ defaultUa: "" }).find((s) => s.key === key); // new each time: some stores remember their collections
	const config = { dbDir, maxPages: null, concurrency: 1, staggerMs: 0, discoveryGuess: 1, discoveryStep: 1 };
	const kept = new Map(products.map((p) => [p.handle, []]));
	const unsure = new Set();
	const handleOf = (url) => decodeURIComponent(new URL(url).pathname.split("/products/")[1].replace(/\/+$/, ""));

	for (const cat of store.categories) {
		const { http, unanswered } = answers(products);
		const base = buildCategoryContext(store, cat, () => "", config);
		let found = new Map();
		let failed = null;
		const ctx = { ...base, config, logger: quiet, http, takeDiscovered: (discovered) => { found = discovered; } };
		const prevDb = readDb(ctx.dbFile);
		try {
			await discoverAndScanCategory(ctx, prevDb, {});
		} catch (e) {
			failed = e;
		}
		for (const item of found.values()) kept.get(handleOf(item.url)).push({ cat, dbFile: ctx.dbFile, item });
		if (failed === null && unanswered.length === 0) continue;

		// This scraper reads web pages or a search service. It keeps what is in the collection it starts from.
		const shelf = cat.startUrl?.match(/\/collections\/([^/?#]+)/)?.[1];
		const left = products.filter((p) => !kept.get(p.handle).some((k) => k.cat === cat));
		if (shelf === undefined) {
			if (failed !== null && unanswered.length === 0) console.error(`${key} ${cat.key}: ${failed.stack}`);
			for (const p of left) unsure.add(p.handle);
			continue;
		}
		for (const p of left.filter((x) => x.collections.includes(shelf))) {
			const url = normalizeShopifyProductUrl(`https://${store.host}/products/${p.handle}`);
			const variant = pickShopifyInStockVariant(p.variants);
			const price = priceFromShopifyDollarsStr(variant.price);
			const item = { name: sanitizeName(p.title), price: store.gstIncluded ? removeGst(price) : price, url, sku: resolveShopifyProductSku(p, variant, url, { store }), img: p.images[0]?.src ?? "" };
			kept.get(p.handle).push({ cat, dbFile: ctx.dbFile, item });
		}
	}
	for (const [handle, places] of kept) {
		if (places.length > 0) unsure.delete(handle);
		else kept.delete(handle);
	}
	return { kept, unsure };
}
