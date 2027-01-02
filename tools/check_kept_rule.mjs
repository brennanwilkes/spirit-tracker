#!/usr/bin/env node
// node tools/check_kept_rule.mjs            offline: every store's scraper, asked about made-up bottles
// node tools/check_kept_rule.mjs --live     asks each Shopify store about ~60 real products and compares the answer with what its last scan saved
//                                           (run it from GitHub: .github/workflows/check_kept_rule.yaml). Run both from a folder with data/db.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fromStorefront, keptByScraper } from "./lib/kept_by_scraper.mjs";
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
	console.log(`ok: ${cases.length} stores keep their own bottles and nothing else`);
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
	const products = [...new Map(found.map(fromStorefront).filter((p) => p.variants.some((v) => v.available)).map((p) => [p.handle, p])).values()];
	const { kept, unsure } = await keptByScraper(store.key, products, DB_DIR);
	const saved = new Map(inStock.map((r) => [linkKey(r.url), r]));
	const wrong = [];
	for (const p of products) {
		const row = saved.get(linkKey(`https://${store.host}/products/${p.handle}`));
		const mine = kept.get(p.handle)?.[0].item;
		if (row !== undefined && mine === undefined) wrong.push(`${unsure.has(p.handle) ? "UNSURE" : "WOULD MISS"} ${p.handle} (in ${p.collections.join(", ")})`);
		if (row === undefined && mine !== undefined) wrong.push(`would add ${p.handle}: ${mine.name} ${mine.price}`);
		if (row !== undefined && mine !== undefined && (row.sku !== mine.sku || row.price !== mine.price || row.name !== mine.name)) wrong.push(`differs ${p.handle}: ${row.name} ${row.sku} ${row.price} / ${mine.name} ${mine.sku} ${mine.price}`);
	}
	if (wrong.some((w) => /^(WOULD MISS|UNSURE)/.test(w))) bad++;
	console.log(`${store.key}: ${products.length} for sale, ${kept.size} kept, ${products.filter((p) => saved.has(linkKey(`https://${store.host}/products/${p.handle}`))).length} saved by the last scan${wrong.map((w) => `\n   ${w}`).join("")}`);
}
check.cursor = {};
const only = process.argv[3]?.split(",");
await Promise.all(createStores({ defaultUa: "" }).filter((s) => only === undefined || only.includes(s.key)).map(check));
process.exitCode = bad > 0 ? 1 : 0;
