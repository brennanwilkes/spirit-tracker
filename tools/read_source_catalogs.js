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

// Catalogue layout unknown: save the start page, the sitemap and a few shop-like pages to look at.
const EXPLORE = {
	mb_liquormarts: ["https://www.liquormarts.ca/", "https://www.liquormarts.ca/premium-spirit-release-draw"],
	sk_sobeys: ["https://liquor.sobeys.com/"],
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
	return `${rows.length} products`;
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
	const all = [...Object.keys(SHOPIFY), ...Object.keys(EXPLORE)];
	const ids = o === -1 ? all : process.argv[o + 1].split(",");
	const unknown = ids.filter((id) => !all.includes(id));
	if (unknown.length) throw new Error(`Unknown source: ${unknown.join(", ")}`);
	fs.mkdirSync(dir, { recursive: true });

	// One after another: all Shopify shops share one rate limit per visitor address.
	for (const id of ids) {
		try {
			const detail = SHOPIFY[id] ? await readShopify(id, SHOPIFY[id], dir) : await explore(id, EXPLORE[id], dir);
			console.log(`READ  ${id.padEnd(26)} ${detail}`);
		} catch (err) {
			console.log(`FAIL  ${id.padEnd(26)} ${err.message.replace(/\s+/g, " ").slice(0, 220)}`);
		}
		await sleep(PAUSE_MS);
	}
}

main();
