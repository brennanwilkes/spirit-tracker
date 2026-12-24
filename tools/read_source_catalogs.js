#!/usr/bin/env node
"use strict";
// Hand-run, read-only: saves what each source below shows, for stores that refuse our home connection.
// Run on CI by .github/workflows/source_access.yaml ("read" input), which uploads the folder as an artifact.
//   node tools/read_source_catalogs.js <out dir> [--only id,id]

const fs = require("fs");
const path = require("path");
const { setTimeout: sleep } = require("timers/promises");
const { createHttpClient } = require("../src/core/http");

const UA = fs
	.readFileSync(path.join(__dirname, "../src/main.js"), "utf8")
	.match(/^const DEFAULT_UA = "([^"]+)"/m)[1];
const http = createHttpClient({ maxRetries: 2, timeoutMs: 40000, defaultUa: UA, logger: null });

const SHOPIFY = {
	sk_willowpark: "https://willowparkwines-sk.com",
	sk_coop: "https://shopliquoryxe.ca",
	sk_scarthstreet: "https://www.scarthstreetliquor.com",
	ns_liquidassets: "https://lqans.com",
	ns_highspirits: "https://high-spirits.ca",
	ns_waternwine: "https://waternwine.ca",
	sk_wineandbeyond: "https://www.wineandbeyond.ca/collections/sk-taxliq-collection",
	sk_wineandbeyond_spirits: "https://www.wineandbeyond.ca/collections/sask-taxliqspir",
};

// Distillery shops outside BC and Alberta. "--only distilleries" reads them all.
const DISTILLERIES = [
	"jpwiserstour.ca",
	"polonee.com",
	"ltddistillery.com",
	"lostcraft.ca",
	"reidsdistillery.com",
	"spiritofyork.com",
	"drinklocalspirits.com",
	"nickel9distillery.com",
	"northspirit.ca",
	"maverickdirect.ca",
	"drinkwillibald.com",
	"eloradistillingcompany.com",
	"spydistillery.com",
	"beattiesdistillers.com",
	"barnstormerbrewing.com",
	"crosscutdistillery.ca",
	"cirkadistilleries.com",
	"beauregardbrasseriedistillerie.com",
	"bluepearldistillerie.com",
	"sfrdistillery.com",
	"vodkow.com",
	"wildlot.ca",
	"kinsip.ca",
	"klcraftdistillery.ca",
	"quebecol.ca",
	"micheljodoin.ca",
	"ubald.ca",
	"stateraspirits.com",
	"distilleriedufjord.com",
	"camerisesmistouk.com",
	"menaud.ca",
	"distilleriemitis.com",
	"straitshine.com",
	"caldera.ca",
	"barrellingtidedistillery.com",
	"firstlightdistillery.ca",
	"gagetowndistillingcidery.ca",
	"ironworksdistillery.com",
	"jamesroue.com",
	"jdshore.ca",
	"thenewfoundlanddistillery.com",
	"luckybastard.ca",
	"stillwatersdistillery.com",
	"wildlifedistillery.ca",
];
for (const host of DISTILLERIES) SHOPIFY[`d_${host}`] = `https://${host}`;

// Catalogue layout unknown: save the start page, the sitemap and a few shop-like pages to look at.
const EXPLORE = {
	mb_liquormarts: ["https://www.liquormarts.ca/", "https://www.liquormarts.ca/premium-spirit-release-draw"],
	sk_sobeys: ["https://liquor.sobeys.com/"],
};
// Manitoba's government list: 60 spirits a page. Stock is a class on each card, so no product pages are needed.
const LIQUOR_MARTS = "https://www.liquormarts.ca/category-type/spirits?search_api_fulltext=&f%5B0%5D=category_type%3A715&page=";
// Shopify's per-product file says whether stock is counted; the bulk list does not.
const STOCK_SAMPLE = {
	sk_willowpark: 5,
	sk_coop: 25,
	ns_liquidassets: 5,
};
const EXPLORE_LINK = /spirit|whisk|scotch|bourbon|\brum\b|\bgin\b|product|catalog|shop|liquor|release|lottery|store/i;
const EXPLORE_PAGES = 15;
const PAUSE_MS = 2500;

async function readShopify(id, base, dir) {
	const products = [];
	for (let page = 1; ; page++) {
		const { json } = await http.fetchJsonWithRetry(`${base}/products.json?limit=250&page=${page}`, id, UA);
		products.push(...json.products);
		if (json.products.length < 250) break;
		await sleep(PAUSE_MS);
	}
	const rows = products.map((p) => ({
		title: p.title,
		vendor: p.vendor,
		type: p.product_type,
		handle: p.handle,
		created: p.created_at,
		updated: p.updated_at,
		tags: p.tags,
		variants: p.variants.map((v) => ({
			title: v.title,
			sku: v.sku,
			price: v.price,
			compareAt: v.compare_at_price,
			available: v.available,
			taxable: v.taxable,
		})),
	}));
	fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(rows));
	if (!STOCK_SAMPLE[id]) return `${rows.length} products`;

	const spirits = rows.filter((r) => /^(spirits?|gin)$/i.test(r.type));
	const step = Math.max(1, Math.floor(spirits.length / STOCK_SAMPLE[id]));
	const sample = [];
	for (let i = 0; i < spirits.length && sample.length < STOCK_SAMPLE[id]; i += step) {
		await sleep(PAUSE_MS);
		const { json } = await http.fetchJsonWithRetry(`${base}/products/${spirits[i].handle}.js`, id, UA);
		sample.push({ handle: json.handle, title: json.title, variants: json.variants });
	}
	fs.writeFileSync(path.join(dir, `${id}-stock.json`), JSON.stringify(sample, null, 1));
	return `${rows.length} products, ${sample.length} stock samples`;
}

async function readLiquorMarts(id, dir) {
	const rows = new Map();
	let total = null;
	for (let page = 0; total === null || page * 60 < total; page++) {
		if (page) await sleep(PAUSE_MS);
		const { text } = await http.fetchTextWithRetry(LIQUOR_MARTS + page, id, UA);
		const count = text.match(/Displaying\s+[\d,]+\s*-\s*[\d,]+\s+of\s+([\d,]+)/);
		if (!count) throw new Error(`page ${page}: no result count`);
		total = Number(count[1].replace(/,/g, ""));
		const before = rows.size;
		for (const [, card] of text.matchAll(/<article>([\s\S]*?)<\/article>/g)) {
			const pick = (re) => card.match(re)?.[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
			const item = pick(/field--product-title">([^<]*)/);
			if (!item) continue;
			rows.set(item, {
				item,
				name: pick(/field-content">([^<]*)/),
				size: pick(/field--package-size">([^<]*)/),
				prices: pick(/field--package-size">[^<]*<\/div>([\s\S]*?)<div class="field--available-online/),
				stock: pick(/class="(field--out-of-stock[^"]*)"/),
				online: pick(/class="(field--available-online[^"]*)"/),
				program: pick(/marketing_program">([\s\S]*?)<\/div>/),
			});
		}
		if (rows.size === before) throw new Error(`page ${page}: no new products (${rows.size} of ${total})`);
	}
	fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify([...rows.values()]));
	return `${rows.size} of ${total} products`;
}

async function explore(id, starts, dir) {
	const [start] = starts;
	const host = new URL(start).host;
	const queue = [...starts, new URL("/robots.txt", start).href, new URL("/sitemap.xml", start).href];
	const seen = new Set(queue);
	const log = [];
	for (let i = 0; i < queue.length && i < EXPLORE_PAGES; i++) {
		if (i) await sleep(PAUSE_MS);
		try {
			const { text } = await http.fetchTextWithRetry(queue[i], id, UA);
			fs.writeFileSync(path.join(dir, `${id}-${i}.txt`), text);
			log.push(`${i}\tok\t${text.length}\t${queue[i]}`);
			for (const [, href] of text.matchAll(/href=["']([^"'#]+)/g)) {
				if (!URL.canParse(href, queue[i])) continue;
				const url = new URL(href, queue[i]);
				if (url.host !== host || seen.has(url.href) || !EXPLORE_LINK.test(url.pathname)) continue;
				if (/\.(css|js|png|jpe?g|svg|ico|webp|woff2?|pdf)$/i.test(url.pathname)) continue;
				seen.add(url.href);
				queue.push(url.href);
			}
		} catch (err) {
			log.push(`${i}\tFAIL ${err.message.replace(/\s+/g, " ").slice(0, 140)}\t0\t${queue[i]}`);
			if (i === 0) break;
		}
	}
	fs.writeFileSync(path.join(dir, `${id}-pages.tsv`), log.concat(queue.slice(EXPLORE_PAGES).map((u) => `-\tnot read\t0\t${u}`)).join("\n"));
	const read = log.filter((l) => l.includes("\tok\t")).length;
	if (!read) throw new Error(log[0]);
	return `${read} of ${log.length} pages saved`;
}

async function main() {
	const dir = process.argv[2];
	if (!dir || dir.startsWith("--")) throw new Error("Usage: read_source_catalogs.js <out dir> [--only id,id]");
	const o = process.argv.indexOf("--only");
	const all = [...Object.keys(SHOPIFY), "mb_liquormarts_spirits", ...Object.keys(EXPLORE)];
	const ids = o === -1 ? all : process.argv[o + 1].split(",").flatMap((id) => (id === "distilleries" ? DISTILLERIES.map((h) => `d_${h}`) : id));
	const unknown = ids.filter((id) => !all.includes(id));
	if (unknown.length) throw new Error(`Unknown source: ${unknown.join(", ")}`);
	fs.mkdirSync(dir, { recursive: true });

	// One after another: all Shopify shops share one rate limit per visitor address.
	for (const id of ids) {
		try {
			let detail;
			if (SHOPIFY[id]) detail = await readShopify(id, SHOPIFY[id], dir);
			else if (EXPLORE[id]) detail = await explore(id, EXPLORE[id], dir);
			else detail = await readLiquorMarts(id, dir);
			console.log(`READ  ${id.padEnd(26)} ${detail}`);
		} catch (err) {
			console.log(`FAIL  ${id.padEnd(26)} ${err.message.replace(/\s+/g, " ").slice(0, 220)}`);
		}
		await sleep(PAUSE_MS);
	}
}

main();
