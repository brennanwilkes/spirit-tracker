#!/usr/bin/env node
// node tools/check_kept_rule.mjs            offline: every store's scraper, asked about made-up bottles
// node tools/check_kept_rule.mjs --live     asks each Shopify store about ~60 real products and compares the answer with what its last scan saved
//                                           (run it from GitHub: .github/workflows/check_kept_rule.yaml). Run both from a folder with data/db.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fromStorefront, keptByScraper, shelvesOf } from "./lib/kept_by_scraper.mjs";
import { linkKey } from "./lib/store_links.mjs";

const require = createRequire(import.meta.url);
const { createStores } = require("../src/stores");
const { listDbFiles } = require("../src/tracker/db");
const { storeIdFromDbPath } = require("../src/utils/sku_collisions");
const DB_DIR = path.join("data", "db");

const rowsOf = (key) => listDbFiles(DB_DIR).filter((f) => storeIdFromDbPath(f) === key).flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")).items);
const live = process.argv.includes("--live");

if (!live) {
	const product = (handle, collections, more = {}) => fromStorefront({
		id: "gid://shopify/Product/9", handle, title: handle, descriptionHtml: "", vendor: "", productType: "", tags: [], images: { nodes: [] },
		variants: { nodes: [{ title: "750 mL", sku: "123456", availableForSale: true, price: { amount: "99.0" } }] }, collections: { nodes: collections.map((h) => ({ handle: h })) }, ...more,
	});
	const cases = [
		["parksideliquor", product("royal-reserve", ["whisky", "all-products"]), product("fireball", ["all-spirits", "mickeys"])],
		["wineandbeyond", product("lagavulin-16", ["whiskey"]), product("malibu", ["liqueurs"])],
		["vessel", product("springbank-10", ["whisky"]), product("wee-angry-scotch-ale", ["beer"])],
		["willowpark", product("springbank-10", ["scotch"]), product("chablis", ["white-wine"])],
		["bsw", product("springbank-10", ["scotch-whisky"]), product("chablis", ["white-wine"])],
		["legacyliquorab", product("pikesville", ["rare"]), product("casamigos", ["tequila"])],
		["craftcellars", product("springbank-12-cs", ["new-arrivals"], { title: "Springbank 12 Year Old Cask Strength 2025", tags: ["Campbeltown", "Scotch Whisky", "Single Malt"] }), product("joiefarm-brut", ["wine"], { title: "JoieFarm Quotidien Brut", tags: ["Sparkling Wine"] })],
	];
	for (const [key, ours, other] of cases) {
		const { kept, unsure } = await keptByScraper(key, [ours, other], DB_DIR);
		assert.deepEqual([[...kept.keys()], [...unsure]], [[ours.handle], []], key);
		assert.ok(kept.get(ours.handle).every((k) => k.item.price === "$99.00" && fs.existsSync(k.dbFile)), `${key}: ${JSON.stringify(kept.get(ours.handle))}`);
	}
	// The two emails of 2027-01-01: a moonshine mini and an ale, whose names sound like ours.
	const img = (url) => ({ images: { nodes: [{ url }] } });
	for (const [key, p] of [["parksideliquor", product("ole-smoky-strawberry-cream-50ml", ["all-spirits", "mickeys"], { title: "Ole Smoky Wc Strawberry Moonshine 50mL", productType: "Spirits/Whisky" })], ["vessel", product("russell-brewing-co-a-wee-angry-scotch-ale", ["beer"], { title: "Russell Brewing Co - A Wee Angry Scotch Ale" })]]) {
		const { kept, unsure } = await keptByScraper(key, [p], DB_DIR);
		assert.equal(kept.size + unsure.size, 0, p.title);
		assert.ok(!(await shelvesOf(key)).some((s) => p.collections.includes(s)), p.title);
	}
	// Scrapers that read web pages: saved with the same name, price and code as the scan gives (real rows, 2027-01-02).
	const at = (amount, sku) => ({ variants: { nodes: [{ title: "750 mL", sku, availableForSale: true, price: { amount } }] } });
	for (const [key, p, want] of [
		["willowpark", product("glenfarclas-1972-850446", ["scotch"], { title: "Glenfarclas 1972 Family Casks Single Malt", ...at("8999.99", "1") }), ["Glenfarclas 1972 Family Casks Single Malt", "$8,999.99", "850446"]],
		["willowpark", product("aglc-eau-claire-parlour-gin-789514", ["gin"], { title: "Eau Claire Distillery 'Parlour' Gin", ...at("47.49", "766512") }), ["Eau Claire Distillery 'Parlour' Gin", "$47.49", "789514"]],
		["vessel", product("hendricks-neptunia-gin", ["gin"], { title: "Hendrick's - Neptunia Gin", ...at("59.99", "1"), ...img("https://cdn.shopify.com/s/files/1/0/files/393807.jpg?v=1") }), ["Hendrick's - Neptunia Gin", "$59.99", "393807"]],
		["bsw", product("hamilton-jamaican-pot-still-black", ["rum"], { title: "Hamilton Jamaican Pot Still Black Rum 46.5% ABV", ...at("1054.99", "893900") }), ["Hamilton Jamaican Pot Still Black Rum 46.5% ABV", "$1,054.99", "893900"]],
	]) {
		const { item } = (await keptByScraper(key, [p], DB_DIR)).kept.get(p.handle)[0];
		assert.deepEqual([item.name, item.price, item.sku], want);
	}
	for (const s of createStores({ defaultUa: "" }).filter((x) => x.itemFromShopify !== undefined)) assert.equal((await shelvesOf(s.key)).length, s.categories.length, s.key);
	assert.equal(await shelvesOf("craftcellars"), null, "goes through the whole shop");
	console.log(`ok: ${cases.length} stores keep their own bottles and nothing else`);
	process.exit(0);
}

// --live why:<store>/<handle>,...   what each of the shop's feeds says about one product, and where it is on the page the scraper reads.
if (process.argv[3]?.startsWith("why:")) {
	const get = async (url, init = {}) => {
		await new Promise((r) => setTimeout(r, 400));
		const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
		return res.ok ? res.text() : `HTTP ${res.status}`;
	};
	const json = async (...a) => {
		const t = await get(...a);
		return /^\s*\{/.test(t) ? JSON.parse(t) : t.slice(0, 80);
	};
	const lists = new Map();
	for (const [key, handle] of process.argv[3].slice(4).split(",").map((x) => x.split("/"))) {
		const store = createStores({ defaultUa: "" }).find((s) => s.key === key);
		const base = `https://${store.host}`;
		const say = (from, what) => console.log(`  ${from}: ${JSON.stringify(what)}`);
		console.log(`\n== ${key} ${handle}   our data: ${rowsOf(key).filter((r) => r.url.endsWith(`/${handle}`)).map((r) => `${r.price} ${r.sku}`).join(" | ")}`);
		if (!lists.has(key)) {
			const all = [];
			for (let page = 1; page <= 12; page++) {
				const j = await json(`${base}/products.json?limit=250&page=${page}`);
				if (!j.products?.length) break;
				all.push(...j.products);
			}
			lists.set(key, all);
		}
		say("products.json", lists.get(key).find((p) => p.handle === handle)?.variants.map((v) => [v.title, v.sku, v.available, v.price, v.compare_at_price]) ?? "not in it");
		const js = await json(`${base}/products/${handle}.js`);
		say("product.js", js.variants?.map((v) => [v.title, v.sku, v.available, v.price, v.compare_at_price]) ?? js);
		for (const context of ["", "@inContext(country: CA)", "@inContext(country: US)"]) {
			const query = `query ${context} { product(handle: ${JSON.stringify(handle)}) { variants(first: 20) { nodes { title sku availableForSale price { amount currencyCode } compareAtPrice { amount } } } } }`;
			const r = await json(`${base}/api/2026-07/graphql.json`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
			say(`storefront ${context}`, r.data?.product?.variants.nodes.map((v) => [v.title, v.sku, v.availableForSale, v.price.amount, v.price.currencyCode, v.compareAtPrice?.amount]) ?? r);
		}
		if (store.parseProducts === undefined) continue;
		const html = await get(store.categories[0].startUrl);
		const at = html.indexOf(`/products/${handle}`);
		const marks = [...html.matchAll(/id="shopify-section-[^"]*"|data-section-type="[^"]*"|class="[^"]*(?:collection-grid|grid--uniform|recommend|featured)[^"]*"/g)].map((m) => `${m.index} ${m[0].slice(0, 110)}`);
		console.log(`  page: ${html.length} bytes, product at ${at}: ${html.slice(Math.max(0, at - 120), at + 90).replace(/\s+/g, " ")}\n  cards at ${[...html.matchAll(/\bgrid-product__title\b/g)].map((m) => m.index).join(" ").slice(0, 400)}\n  marks:\n    ${marks.join("\n    ")}`);
	}
	process.exit(0);
}

const PRODUCT = `id handle title descriptionHtml vendor productType tags images(first: 1) { nodes { url } }
  variants(first: 20) { nodes { title sku availableForSale price { amount } } } collections(first: 100) { nodes { handle } }`;
let bad = 0;
async function check(store) {
	const ask = async (query) => {
		const res = await fetch(`https://${store.host}/api/2026-07/graphql.json`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(15000) });
		if (!res.ok || !/json/.test(res.headers.get("content-type") ?? "")) throw new Error(`HTTP ${res.status}`);
		const { data, errors } = await res.json();
		if (errors !== undefined) throw new Error(JSON.stringify(errors).slice(0, 200));
		return data;
	};
	const rows = rowsOf(store.key);
	const inStock = rows.filter((r) => !r.removed && /\/products\//.test(r.url));
	if (inStock.length === 0) return;
	const step = Math.max(1, Math.floor(inStock.length / 30));
	const handles = inStock.filter((_, i) => i % step === 0).slice(0, 30).map((r) => decodeURIComponent(new URL(r.url).pathname.split("/products/")[1]));
	const found = [];
	try {
		for (let i = 0; i < 30; i += 5) found.push(...(await ask(`query @inContext(country: CA) { products(first: 5, sortKey: UPDATED_AT, reverse: true${i === 0 ? "" : `, after: "${check.cursor[store.key]}"`}) { pageInfo { endCursor } nodes { ${PRODUCT} } } }`).then((d) => { check.cursor[store.key] = d.products.pageInfo.endCursor; return d.products.nodes; })));
		for (let i = 0; i < handles.length; i += 5) found.push(...Object.values(await ask(`query @inContext(country: CA) { ${handles.slice(i, i + 5).map((h, n) => `p${n}: product(handle: ${JSON.stringify(h)}) { ${PRODUCT} }`).join(" ")} }`)).filter((p) => p !== null));
	} catch (e) {
		console.log(`?? ${store.key}: ${e.message}`);
		return;
	}
	// The drop watcher's own question (spirit-tracker-api src/drops/ours.ts), at its full size: a shop that finds it too big would hide every quiet drop.
	try {
		await ask(`query @inContext(country: CA) { ${handles.slice(0, 7).map((h, n) => `p${n}: product(handle: ${JSON.stringify(h)}) { title descriptionHtml productType tags availableForSale priceRange { minVariantPrice { amount } } collections(first: 100) { nodes { handle } } }`).join(" ")} }`);
	} catch (e) {
		bad++;
		console.log(`REFUSES THE WATCHER'S QUESTION ${store.key}: ${e.message}`);
	}
	const products = [...new Map(found.map(fromStorefront).filter((p) => p.variants.some((v) => v.available)).map((p) => [p.handle, p])).values()];
	const { kept, unsure } = await keptByScraper(store.key, products, DB_DIR);
	const saved = new Map(inStock.map((r) => [linkKey(r.url), r]));
	const wrong = [];
	const shelves = await shelvesOf(store.key);
	for (const h of kept.keys()) if (shelves !== null && !products.find((p) => p.handle === h).collections.some((c) => shelves.includes(c))) wrong.push(`WOULD MISS ${h}: kept, but in none of the published collections`);
	for (const p of products) {
		const row = saved.get(linkKey(`https://${store.host}/products/${p.handle}`));
		const mine = kept.get(p.handle)?.[0].item;
		if (row !== undefined && mine === undefined && shelves !== null && !p.collections.some((c) => shelves.includes(c))) {
			wrong.push(`SCRAPER PICKS UP TOO MUCH: ${p.handle} is in none of its collections (in ${p.collections.join(", ")})`);
			continue;
		}
		if (row !== undefined && mine === undefined) wrong.push(`${unsure.has(p.handle) ? "UNSURE" : "WOULD MISS"} ${p.handle} (in ${p.collections.join(", ")})`);
		if (row === undefined && mine !== undefined) wrong.push(`would add ${p.handle}: ${mine.name} ${mine.price}`);
		if (row !== undefined && mine !== undefined && (row.sku !== mine.sku || row.price !== mine.price || row.name !== mine.name)) wrong.push(`differs ${p.handle}: ${row.name} ${row.sku} ${row.price} / ${mine.name} ${mine.sku} ${mine.price}`);
	}
	if (wrong.some((w) => /^(WOULD MISS|UNSURE)/.test(w))) bad++;
	console.log(`${store.key}: ${products.length} for sale, ${kept.size} kept, reads ${shelves === null ? "the whole shop" : shelves.length + " collections"}, ${products.filter((p) => saved.has(linkKey(`https://${store.host}/products/${p.handle}`))).length} saved by the last scan${wrong.map((w) => `\n   ${w}`).join("")}`);
}
check.cursor = {};
const only = process.argv[3]?.split(",");
await Promise.all(createStores({ defaultUa: "" }).filter((s) => only === undefined || only.includes(s.key)).map(check));
process.exitCode = bad > 0 ? 1 : 0;
