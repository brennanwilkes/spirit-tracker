#!/usr/bin/env node
/* Looks at the sold-out bottles most likely to restock (lookup/hot.json, see tools/lib/hot_pages.mjs) at the shops the drop watcher's Worker cannot read.
 * Run through a VPN by .github/workflows/hot_pages.yaml. Prints "hot restock" lines and saves nothing itself: tools/hot_finds.mjs picks the shops
 * that get a fast lane scan, and that scan decides what is saved and alerted.
 *
 *   node tools/check_hot_pages.mjs [--skip store,store] [--per-store 12] [--github-output file] [--memory file.json]
 *
 * per-store: for shops read page by page. github-output: gets the shops whose pages do not tell, which the workflow reads with their own
 * scraper (tools/check_hot_scan.mjs): often=<store,store> (many listed bottles) every run, in_turn=<store> every 6 hours.
 * memory: { store: { next, unreadable, tooSlow } }, kept between runs. next: a shop is asked again only after PACE for each request it took, and after an
 * hour if it refused. unreadable: pages that did not tell are not read again for a day.
 * tooSlow: set by the workflow when the store's own scraper ran out of time (RMWSB takes over 1,100 requests); not scanned again for a week.
 *
 * WooCommerce shops are also asked for their 50 newest products: a whisky, rum or gin in stock that our data does not have is a "hot new" line.
 *
 * Keeps no state: once a scan has saved a restock, the bottle leaves the list at the next deploy. */
import fs from "node:fs";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";

import { linkKey } from "./lib/store_links.mjs";
import { resolveItemSpiritTypes } from "../viz/app/spirit_types.js";

const require = createRequire(import.meta.url);
const { createHttpClient } = require("../src/core/http.js");
const { isNonSpiritName } = require("../src/utils/nonspirit_names.js");

const { values } = parseArgs({ options: { skip: { type: "string", default: "" }, "per-store": { type: "string", default: "12" }, "github-output": { type: "string" }, memory: { type: "string" }, pass: { type: "string" } } });
const LOOKUP = "https://spirit.codexwilkes.com/data/api/v1/lookup";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Safari/537.36"; // as in src/main.js
const IN_ONE_REQUEST = 90; // WooCommerce returns at most 100
const SCAN_ALWAYS = 10; // listed bottles that make a whole scan worth it every run
const QUARTER = 15 * 60_000; // one run
const PRODUCT_PAGE = /\/(product|shop)\//; // as WooCommerce writes them
const NOT_A_BOTTLE = /beer|\bales?\b|cider|cooler|ticket|tasting|membership|event|class|gift card|glassware|book/i; // as a shop's category
const TURNS = 24; // runs, 6 hours
const PACE = 4 * 60_000; // 15 requests an hour at most; two requests fit in every run
const AFTER_REFUSAL = 3600_000;
const READ_AGAIN = 24 * 3600_000;
const perStore = Number(values["per-store"]);
if (!(perStore > 0)) throw new Error("--per-store must be a positive number");
const skip = new Set(values.skip.split(",").filter(Boolean));

// The scrapers' own client: same headers, and it paces the requests to each shop.
const http = createHttpClient({ maxRetries: 1, timeoutMs: 15_000, defaultUa: UA, logger: null });
const slugOf = (url) => decodeURIComponent(new URL(url).pathname.replace(/\/+$/, "").split("/").pop());

/** WooCommerce answers for all pages in one request. null = not a WooCommerce shop, its API is closed, or it does not take a list. */
async function askWoo(urls) {
	if (urls.length === 0) return null;
	const { json: rows } = await http.fetchJsonWithRetry(`${new URL(urls[0]).origin}/wp-json/wc/store/v1/products?per_page=100&slug=${urls.map((u) => encodeURIComponent(slugOf(u))).join(",")}`, "woo");
	if (!Array.isArray(rows)) return null;
	const bySlug = new Map(rows.map((r) => [decodeURIComponent(r.slug), r.is_in_stock]));
	return new Map(urls.map((u) => [u, { inStock: String(bySlug.get(slugOf(u)) ?? false) }]));
}

/** Newest first is WooCommerce's own order; a bottle put on sale without an email shows up here. */
async function newestWoo(store, origin) {
	const { json: rows } = await http.fetchJsonWithRetry(`${origin}/wp-json/wc/store/v1/products?per_page=50&orderby=date&order=desc`, "woo newest");
	if (!Array.isArray(rows)) throw new Error("no product list");
	const { links } = (await http.fetchJsonWithRetry(`${LOOKUP}/store-${store}.json`, "store file")).json;
	const unknown = rows.filter((r) => {
		if (!r.is_in_stock || links[linkKey(r.permalink)] !== undefined || isNonSpiritName(r.name)) return false;
		if (r.categories.some((c) => NOT_A_BOTTLE.test(c.name))) return false;
		return resolveItemSpiritTypes("", r.permalink, `${r.name} ${r.categories.map((c) => c.name).join(" ")}`) !== null;
	});
	return { read: rows.length, unknown: unknown.map((r) => ({ name: r.name, url: r.permalink })) };
}

/** The signs on a page that may tell stock from no stock. null = the page is gone or leads elsewhere: many shops take sold-out bottles down. */
async function readPage(url) {
	let page;
	try {
		page = await http.fetchTextWithRetry(url, "page");
	} catch (e) {
		if (/^HTTP (404|410)\b/.test(e.message)) return null;
		throw e;
	}
	if (slugOf(page.finalUrl) !== slugOf(url)) return null;
	const html = page.text;
	const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ");
	const tag = html.match(/"availability"\s*:\s*"[^"]*?(\w+)"/i)?.[1] ?? html.match(/availability"[^>]*?(?:content|href)="[^"]*?([\w ]+)"/i)?.[1];
	return {
		tag: tag === undefined ? "none" : String(/^(in ?stock|limitedavailability|onlineonly)$/i.test(tag)),
		flag: html.match(/\b(?:is_)?(?:in_?)?stock(?:_status)?\\*"?\s*:\s*\\*"?(true|false|instock|outofstock)\b/i)?.[1].toLowerCase() ?? "none",
		soldOutText: String(/out of stock|sold out|currently unavailable/i.test(text)),
		cartHidden: String(/cart[\w-]*["'][^>]*style=["'][^"']*display:\s*none/i.test(text)),
		cartText: String(/add to (cart|bag|basket)/i.test(text)),
		// The first buy button is the bottle's own, later ones belong to "you may also like".
		preOrder: String(/^pre/i.test(text.match(/>\s*(add to (?:cart|bag|basket)|pre-?\s?order|buy now|sold out|out of stock)\s*</i)?.[1] ?? "")),
	};
}

/** The signs that differ between pages in stock and pages sold out at this shop. Empty = its pages do not tell. */
function usefulSigns(inStock, soldOut) {
	if (inStock.length === 0 || soldOut.length === 0) return [];
	return Object.keys(inStock[0]).filter((k) => {
		const value = inStock[0][k];
		return inStock.every((s) => s[k] === value) && soldOut.filter((s) => s[k] !== value).length >= 0.75 * soldOut.length;
	});
}

async function checkStore(store, listed, known) {
	if (memory[store]?.unreadable > Date.now()) return { store, pages: listed.length, gone: 0, live: [], signs: [], how: "not read today", refused: null, newest: null, asked: 0, seconds: 0 };
	let asked = 0;
	const started = Date.now();
	// Pages of a shop system the store has left (Silver Springs' old address) would make the one request impossible, and they are dead anyway.
	const current = new URL(known.in[0] ?? listed[0].url).host;
	const isWoo = (u) => PRODUCT_PAGE.test(u) && new URL(u).host === current;
	let pages = listed.filter((p) => isWoo(p.url)).slice(0, IN_ONE_REQUEST);
	let urls = [...known.in.filter(isWoo), ...known.out.filter(isWoo), ...pages.map((p) => p.url)];
	let how = "one request";
	let refused = null;
	if (urls.length > 0) asked++;
	let seen = await askWoo(urls).catch(() => null);
	const answers = (list) => list.filter(isWoo).map((u) => seen.get(u));
	if (seen === null || usefulSigns(answers(known.in), answers([...known.out, ...pages.map((p) => p.url)])).length === 0) {
		how = "page by page";
		pages = listed.slice(0, perStore);
		urls = [...known.in, ...known.out, ...pages.map((p) => p.url)];
		seen = new Map();
		for (const url of urls) {
			asked++;
			try {
				seen.set(url, await readPage(url));
			} catch (e) {
				refused = e.message.slice(0, 60);
				break;
			}
		}
	}
	const newest = refused === null && urls.some(isWoo) ? await newestWoo(store, new URL(urls.find(isWoo)).origin).catch((e) => ({ error: e.message.slice(0, 60) })) : null;
	if (newest !== null) asked++;
	const there = (list) => list.map((u) => seen.get(u)).filter((s) => s !== undefined && s !== null);
	const inStock = there(known.in);
	// The listed bottles were sold out at the last scan, so nearly all of them still show what "sold out" looks like.
	const soldOut = there([...known.out, ...pages.map((p) => p.url)]);
	const signs = usefulSigns(inStock, soldOut);
	const down = [...known.out, ...pages.map((p) => p.url)].filter((u) => seen.get(u) === null).length;
	// A shop that takes nearly every sold-out page down: one that is back up, and looks just like the pages in stock, is for sale.
	if (signs.length === 0 && inStock.length === 2 && JSON.stringify(inStock[0]) === JSON.stringify(inStock[1]) && down >= 4 && soldOut.length <= 0.2 * down) signs.push("page is up");
	const gone = pages.filter((p) => seen.get(p.url) === null).length;
	const mustMatch = signs[0] === "page is up" ? Object.keys(inStock[0]) : signs;
	const live = signs.length === 0 ? [] : pages.filter(({ url }) => seen.get(url) && seen.get(url).preOrder !== "true" && mustMatch.every((k) => seen.get(url)[k] === inStock[0][k]));
	return { store, pages: pages.length, gone, live, signs, how, refused, newest, asked, seconds: Math.round((Date.now() - started) / 1000) };
}

const memory = values.memory !== undefined && fs.existsSync(values.memory) ? JSON.parse(fs.readFileSync(values.memory, "utf8")) : {};
const byStore = new Map();
const { pages: listed, examples } = (await http.fetchJsonWithRetry(`${LOOKUP}/hot.json`, "list")).json;
for (const [store, url, name, score] of listed) {
	if (skip.has(store) || memory[store]?.next > Date.now()) continue;
	if (values.pass !== undefined && (memory[store]?.how === "one request") !== (values.pass === "quick")) continue;
	if (!byStore.has(store)) byStore.set(store, []);
	byStore.get(store).push({ url, name, score });
}
const results = await Promise.all([...byStore].filter(([store]) => examples[store] !== undefined).map(([store, pages]) => checkStore(store, pages, examples[store])));
results.sort((a, b) => b.pages - a.pages);
for (const r of results) {
	const verdict = r.refused !== null ? `REFUSED (${r.refused})` : r.signs.length > 0 ? `ok by ${r.signs.join(" + ")}` : "CANNOT TELL";
	console.log(`${r.store}: ${verdict}; ${r.pages} pages, ${r.gone} taken down, ${r.live.length} in stock; ${r.how}, ${r.asked} requests, ${r.seconds} s`);
	if (r.newest !== null) console.log(`  newest products: ${r.newest.error ?? `${r.newest.read} read, ${r.newest.unknown.length} not in our data`}`);
}
for (const r of results) for (const p of r.live) console.log(`hot restock ${JSON.stringify({ at: new Date().toISOString(), store: r.store, name: p.name, url: p.url, score: p.score })}`);
for (const r of results) for (const p of r.newest?.unknown ?? []) console.log(`hot new ${JSON.stringify({ at: new Date().toISOString(), store: r.store, name: p.name, url: p.url })}`);
if (values.memory !== undefined) {
	for (const r of results) {
		const m = (memory[r.store] ??= {});
		if (r.refused === null && r.how !== "not read today") m.how = r.how;
		m.next = Date.now() + (r.refused !== null ? AFTER_REFUSAL : r.asked * PACE);
		if (r.refused === null && r.signs.length === 0 && r.how !== "not read today") m.unreadable = Date.now() + READ_AGAIN;
	}
	fs.writeFileSync(values.memory, JSON.stringify(memory));
}
const unread = results.filter((r) => r.refused === null && r.signs.length === 0 && !(memory[r.store]?.tooSlow > Date.now())).map((r) => r.store);
const often = unread.filter((store) => byStore.get(store).length >= SCAN_ALWAYS);
const turn = Math.floor(Date.now() / QUARTER) % TURNS;
const inTurn = unread.filter((store) => !often.includes(store)).sort().filter((_, i) => i % TURNS === turn);
console.log(`to be read by their own scraper: ${often.join(", ") || "none"}; their turn now: ${inTurn.join(", ") || "none"}`);
if (values["github-output"] !== undefined) fs.appendFileSync(values["github-output"], `often=${often.join(",")}\nin_turn=${inTurn.join(",")}\n`);
if (results.length > 2 && results.every((r) => r.refused !== null)) throw new Error("every shop refused us");
