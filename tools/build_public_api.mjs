#!/usr/bin/env node
/* Public data files, documented in docs/public-api.md. Run by .github/workflows/pages.yaml on the
 * site artifact, after index.json, skus/, rarity.json, sku_links*.json and sku_hidden.json are in
 * <site-dir>/data. <db-dir>/../db_last_scraped.json gives each store's lastScrapedAt.
 *
 *   node tools/build_public_api.mjs <site-dir> <db-dir>
 *
 * Writes <site-dir>/data/api/v1/. The spirit-tracker-api worker (src/public_api.ts) filters these same
 * files, so removing or changing a field breaks it and every outside caller: do that in a new v2/.
 * Exception: market.bin is private to the spirit-tracker-mcp worker (src/mcp/market.ts reads it).
 */
import fs from "node:fs";
import path from "node:path";
import { selectBestDisplayInfo } from "../viz/app/catalog.js";
import { keySkuForRow, parsePriceToNumber } from "../viz/app/sku.js";
import { buildGroupsAndCanonicalMap, normalizeImplicitSkuKey } from "../viz/app/sku_canonical.js";
import { buildHiddenSet, isHiddenListing } from "../viz/app/hidden.js";
import { STORES, CITIES, FAVOURITE_STORE_IDS, storeById, normalizeStoreId } from "../viz/app/stores.js";
import { resolveItemSpiritTypes, SPIRIT_TYPE_LIST } from "../viz/app/spirit_types.js";
import { PUBLISHED_QUERY_RULES } from "../viz/app/search_aliases.js";
import { buildSearchText } from "../viz/app/search_text.js";
import { parseSizesMlFromText } from "../viz/app/linker_page/size.js";
import { encodeMarket, checkMarket } from "./lib/market_bin.mjs";
import { storeLinkFiles } from "./lib/store_links.mjs";
import { countArrivals, hotPages, pickExamples } from "./lib/hot_pages.mjs";

const [root, dbDir] = process.argv.slice(2);
if (root === undefined || dbDir === undefined) {
	throw new Error("usage: node tools/build_public_api.mjs <site-dir> <db-dir>");
}

// The site-wide flip-flop window (CLAUDE.md §"Flip-Flop"): a change that reverts within it is noise.
const FLIP_FLOP_MS = 48 * 3600 * 1000;
const PACK_RE = /\b(\d*(pack|pk)|set|sampler|bundle|combo|duo|trio)\b|\b([2-9]|\d{2,})\s*x\s*\d+/i;

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, "data", p), "utf8"));
const utc = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const utcOrNull = (ms) => (ms === null ? null : utc(ms));
function parseTime(ts) {
	const ms = Date.parse(ts);
	if (Number.isNaN(ms)) throw new Error(`bad timestamp ${JSON.stringify(ts)}`);
	return ms;
}

const index = readJson("index.json");
const rarity = readJson("rarity.json");
const hidden = readJson("sku_hidden.json");
const links = [...readJson("sku_links.json").links, ...readJson("sku_links_auto.json").links];

const { canonBySku, groupsByCanon } = buildGroupsAndCanonicalMap(links);
const canonical = (sku) => {
	const s = normalizeImplicitSkuKey(sku);
	return canonBySku.get(s) ?? s;
};
const hiddenSet = buildHiddenSet(hidden, (sku) => groupsByCanon.get(canonical(sku)) ?? [canonical(sku)]);

// ── Stores ──────────────────────────────────────────────────────────────────

if (!fs.existsSync(path.join(root, "data", "skus"))) throw new Error("data/skus is missing: every offer would lose its history");

const lastScraped = JSON.parse(fs.readFileSync(path.join(dbDir, "..", "db_last_scraped.json"), "utf8"));
const storeFacts = new Map(STORES.map((s) => [s.id, { epochs: [], scraped: [], offerCount: 0 }]));
for (const file of fs.readdirSync(dbDir)) {
	if (!file.endsWith(".json")) continue;
	const facts = storeFacts.get(normalizeStoreId(file.split("__")[0]));
	if (facts === undefined) throw new Error(`${file}: no store in viz/app/stores.js`);
	const db = JSON.parse(fs.readFileSync(path.join(dbDir, file), "utf8"));
	facts.epochs.push(parseTime(db.createdAt));
	facts.scraped.push(parseTime(lastScraped[file]));
}

// ── Offer history ───────────────────────────────────────────────────────────

/** One store's change log for one sku, as [{ t, price }], price null = out of stock. A sku that moved
 *  category is logged under two db files, so the files' states are merged: in stock in any = in stock. */
function storeTimeline(cache, storeId) {
	const events = [];
	for (const [file, entry] of Object.entries(cache.stores)) {
		if (normalizeStoreId(path.basename(file).split("__")[0]) !== storeId) continue;
		for (const e of entry.events) {
			const inStock = e.p !== undefined;
			const price = inStock ? parsePriceToNumber(e.p) : null;
			// In stock with a blank price is a failed price scrape, not a price change.
			if (inStock && !(price > 0)) continue;
			events.push({ t: parseTime(e.ts), file, price });
		}
	}
	events.sort((a, b) => a.t - b.t);

	const live = new Map();
	const states = [];
	for (const e of events) {
		live.delete(e.file);
		if (e.price !== null) live.set(e.file, e.price);
		const price = live.size > 0 ? [...live.values()].at(-1) : null;
		const last = states.at(-1);
		if (last !== undefined && last.t === e.t) last.price = price;
		else states.push({ t: e.t, price });
	}
	return states;
}

/** Drops spells that revert to the state before them within the flip-flop window. */
function dropFlipFlops(states, sameState) {
	const out = [];
	for (const s of states) {
		if (out.length > 0 && sameState(out.at(-1), s)) continue;
		if (out.length > 1 && sameState(out.at(-2), s) && s.t - out.at(-1).t <= FLIP_FLOP_MS) out.pop();
		else out.push(s);
	}
	return out;
}

function offerHistory(states) {
	const stock = dropFlipFlops(states, (a, b) => (a.price === null) === (b.price === null));
	const prices = dropFlipFlops(states.filter((s) => s.price !== null), (a, b) => a.price === b.price);
	return { stock, prices };
}

// ── Products ────────────────────────────────────────────────────────────────

const groups = new Map();
const seenLive = new Set();
for (const row of index.items) {
	const sku = keySkuForRow(row);
	const store = normalizeStoreId(row.storeLabel);
	if (storeById(store) === null) throw new Error(`unknown store label ${JSON.stringify(row.storeLabel)}`);
	if (isHiddenListing(hiddenSet, store, sku)) continue;
	// Some stores list one product page in two scraped categories (Sierra Springs gin + spirits). It is one
	// offer, but both rows still vote on the product's type.
	const key = JSON.stringify([store, sku, row.url]);
	const duplicate = !row.removed && seenLive.has(key);
	if (!row.removed) seenLive.add(key);
	const id = canonical(sku);
	let rows = groups.get(id);
	if (rows === undefined) groups.set(id, (rows = []));
	rows.push({ row, sku, store, duplicate });
	if (!row.removed && !duplicate) storeFacts.get(store).offerCount++;
}

const historyBySku = new Map();
/** This listing's { stock, prices, firstSeen }; firstSeen null = never seen in stock by either source. */
function listingHistory({ row, sku, store }) {
	let cache = historyBySku.get(sku);
	if (cache === undefined) {
		const file = path.join(root, "data", "skus", `${sku}.json`);
		cache = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
		historyBySku.set(sku, cache);
	}
	const states = cache === null ? [] : storeTimeline(cache, store);
	// index.json's own date is blank on some removed rows, and later than the history on some moved ones.
	const seen = states.length > 0 ? [states[0].t] : [];
	if (row.firstSeenAt !== "") seen.push(parseTime(row.firstSeenAt));
	return { ...offerHistory(states), states, firstSeen: seen.length > 0 ? Math.min(...seen) : null };
}

function offerSize(row) {
	let sizes = parseSizesMlFromText(row.name);
	if (sizes.length === 0) sizes = parseSizesMlFromText(row.url.replace(/[-_/]+/g, " "));
	return sizes.length === 1 ? sizes[0] : null;
}

/** Majority of the listings; an ambiguous listing splits its vote. null = none could be typed, or a tie. */
function productType(listings) {
	const votes = new Map(SPIRIT_TYPE_LIST.map((t) => [t.id, 0]));
	for (const { row } of listings) {
		const types = resolveItemSpiritTypes(row.category, row.url, row.name);
		if (types === null) continue;
		for (const t of types) votes.set(t, votes.get(t) + 1 / types.length);
	}
	const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
	return first[1] > second[1] ? first[0] : null;
}

const stats = { noHistory: 0, sharedSku: 0, historyMismatch: 0, noSize: 0 };

function baseOffer({ row, sku, store, history }) {
	const price = parsePriceToNumber(row.price);
	return {
		store,
		sku,
		name: row.name,
		price: price > 0 ? price : null,
		sizeMl: offerSize(row),
		pack: PACK_RE.test(row.name),
		url: row.url,
		firstSeenAt: utcOrNull(history.firstSeen),
	};
}

function liveOffer(listing, live) {
	const { stock, prices } = listing.history;
	const offer = {
		...baseOffer(listing),
		inStockSince: null,
		lastSoldOutAt: null,
		previousPrice: null,
		priceChangedAt: null,
	};
	if (offer.sizeMl === null) stats.noSize++;
	if (stock.length === 0) {
		stats.noHistory++;
		return offer;
	}
	if (stock.at(-1).price === null) {
		stats.historyMismatch++;
		return offer;
	}
	offer.inStockSince = utc(stock.at(-1).t);
	if (stock.length > 1) offer.lastSoldOutAt = utc(stock.at(-2).t);
	// History is kept per store and sku, so two listings sharing both cannot be told apart in it.
	if (live.filter((l) => l.store === listing.store && l.sku === listing.sku).length > 1) stats.sharedSku++;
	else if (prices.at(-1).price !== offer.price) stats.historyMismatch++;
	else if (prices.length > 1) {
		offer.previousPrice = prices.at(-2).price;
		offer.priceChangedAt = utc(prices.at(-1).t);
	}
	return offer;
}

function soldOutOffer(listing) {
	const last = listing.history.stock.at(-1);
	return { ...baseOffer(listing), soldOutAt: last !== undefined && last.price === null ? utc(last.t) : null };
}

const byPrice = (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.store.localeCompare(b.store);

const now = Date.now();
const startedTracking = (store) => (t) => storeFacts.get(store).epochs.some((e) => Math.abs(t - e) <= FLIP_FLOP_MS);

const inStock = [];
const soldOut = [];
const restockable = [];
const examples = new Map(); // store -> { in: [{ t, url }], out: [...] }, t = when that began
for (const [id, rows] of groups) {
	const listings = rows.map((r) => ({ ...r, history: listingHistory(r) }));
	const live = listings.filter((l) => !l.row.removed);

	// Gone from a store = that store lists the product under no other url or sku, and is itself still
	// tracked (a dropped store has every listing flipped to removed, which says nothing about its stock).
	const liveStores = new Set(live.map((l) => l.store));
	const gone = new Map();
	for (const l of listings) {
		if (!l.row.removed || liveStores.has(l.store) || storeFacts.get(l.store).offerCount === 0) continue;
		const offer = soldOutOffer(l);
		const prev = gone.get(l.store);
		if (prev === undefined || (offer.soldOutAt ?? "") > (prev.soldOutAt ?? "")) gone.set(l.store, offer);
	}
	if (live.length === 0 && gone.size === 0) continue;

	const shown = live.length > 0 ? live : listings;
	const { bestName, bestImg } = selectBestDisplayInfo(shown.map((l) => l.row));
	let earliest = null;
	for (const l of listings) {
		if (l.history.firstSeen === null) continue;
		if (earliest === null || l.history.firstSeen < earliest.history.firstSeen) earliest = l;
	}
	const score = rarity.byCanon[id];
	for (const l of listings) {
		const since = l.history.stock.at(-1);
		if (since === undefined || (since.price === null) !== Boolean(l.row.removed)) continue;
		if (!examples.has(l.store)) examples.set(l.store, { in: [], out: [] });
		examples.get(l.store)[l.row.removed ? "out" : "in"].push({ t: since.t, url: l.row.url });
	}
	// History is kept per store and sku, so two pages sharing both count once.
	const timelines = new Map(listings.map((l) => [JSON.stringify([l.store, l.sku]), l]));
	restockable.push({
		arrivals: [...timelines.values()].map((l) => countArrivals(l.history.states, startedTracking(l.store), now)),
		rarity: score === undefined ? null : score.r,
		pages: listings
			.filter((l) => l.row.removed && !liveStores.has(l.store) && storeFacts.get(l.store).offerCount > 0)
			.map((l) => ({ store: l.store, url: l.row.url, name: l.row.name })),
	});
	const aliases = new Set([...(groupsByCanon.get(id) ?? []), ...rows.map((r) => r.sku)]);
	aliases.delete(id);
	const product = {
		id,
		aliases: [...aliases].sort(),
		name: bestName,
		type: productType(shown),
		image: bestImg || null,
		rarity: score === undefined ? null : score.r,
		firstSeenAt: earliest === null ? null : utc(earliest.history.firstSeen),
		// Already on the shelf when we began tracking that store's category: not an arrival date.
		firstSeenAtTrackingStart:
			earliest !== null &&
			startedTracking(earliest.store)(earliest.history.firstSeen),
	};
	if (live.length > 0) {
		const distinct = live.filter((l) => !l.duplicate);
		inStock.push({ ...product, offers: distinct.map((l) => liveOffer(l, distinct)).sort(byPrice) });
	}
	if (gone.size > 0) {
		soldOut.push({ ...product, inStockElsewhere: live.length > 0, offers: [...gone.values()].sort(byPrice) });
	}
}
if (inStock.length === 0) throw new Error("no live products: refusing to publish an empty catalogue");
const byName = (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
inStock.sort(byName);
soldOut.sort(byName);

const stores = STORES.map((s) => {
	const facts = storeFacts.get(s.id);
	return {
		id: s.id,
		label: s.label,
		aliases: s.aliases,
		country: "CA",
		region: s.region,
		cities: s.cities ?? [],
		favourite: FAVOURITE_STORE_IDS.has(s.id),
		trackedSince: facts.epochs.length > 0 ? utc(Math.min(...facts.epochs)) : null,
		lastScrapedAt: facts.scraped.length > 0 ? utc(Math.max(...facts.scraped)) : null,
		offerCount: facts.offerCount,
	};
});

// ── Output ──────────────────────────────────────────────────────────────────

const outDir = path.join(root, "data", "api", "v1");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, "lookup"), { recursive: true });
const generatedAt = utc(parseTime(index.generatedAt));
const files = [];

const storeIndex = new Map(stores.map((s, i) => [s.id, i]));
const day = (iso) => (iso === null ? 0 : Math.floor(Date.parse(iso) / 86400000));

/** The worker's filter columns. It has 10 ms of CPU, too little to parse the whole product file, so it
 *  filters on these and reads only the matching products by byte offset. 0 = unknown / not applicable. */
function lookupFor(list, offsets, bytes) {
	const lk = {
		version: 1,
		generatedAt,
		bytes,
		stores: stores.map((s) => [s.id, s.region, s.cities, s.favourite]),
		// Per product. first: day first seen, negative when that is only our tracking start.
		offsets,
		offers: [],
		rarity: [],
		first: [],
		// Per offer, in product order. event: day restocked (in stock) or sold out (sold out).
		store: [],
		price: [],
		size: [],
		pack: [],
		drop: [],
		event: [],
		// Applied to a typed query before it is split into words: the other half of the aliases in `text`.
		queryRules: PUBLISHED_QUERY_RULES,
		// One line per product: its skus, a tab, its searchable text.
		text: "",
	};
	const lines = [];
	for (const p of list) {
		lk.offers.push(p.offers.length);
		lk.rarity.push(p.rarity);
		lk.first.push(day(p.firstSeenAt) * (p.firstSeenAtTrackingStart ? -1 : 1));
		for (const o of p.offers) {
			lk.store.push(storeIndex.get(o.store));
			lk.price.push(o.price ?? 0);
			lk.size.push(o.sizeMl ?? 0);
			lk.pack.push(o.pack ? 1 : 0);
			const dropped = o.soldOutAt === undefined && o.previousPrice !== null && o.previousPrice > o.price;
			lk.drop.push(dropped ? day(o.priceChangedAt) : 0);
			if (o.soldOutAt !== undefined) lk.event.push(day(o.soldOutAt));
			else lk.event.push(o.lastSoldOutAt === null ? 0 : day(o.inStockSince));
		}
		const names = [p.name, ...p.offers.map((o) => o.name)];
		const words = new Set(buildSearchText(names.join(" | ")).split(" "));
		lines.push(`${[p.id, ...p.aliases].join(" ")}\t${[...words].join(" ")}`);
	}
	lk.text = lines.join("\n");
	return lk;
}

function write(name, text, count) {
	fs.writeFileSync(path.join(outDir, name), text);
	files.push({ path: name, count, bytes: Buffer.byteLength(text) });
}

const marketFiles = [];
write("stores.json", JSON.stringify({ version: 1, generatedAt, cities: CITIES, stores }), stores.length);
for (const [stock, products] of [["in", inStock], ["out", soldOut]]) {
	for (const type of [...SPIRIT_TYPE_LIST.map((t) => t.id), null]) {
		const list = products.filter((p) => p.type === type);
		const name = `${type ?? "untyped"}${stock === "out" ? "-soldout" : ""}.json`;
		const chunks = [JSON.stringify({ version: 1, generatedAt, type, stock }).slice(0, -1) + ',"products":[\n'];
		let at = Buffer.byteLength(chunks[0]);
		// [start, end) of product i is offsets[i] .. offsets[i + 1] - 2 (the ",\n" between products).
		const offsets = [at];
		list.forEach((p, i) => {
			const text = JSON.stringify(p) + (i < list.length - 1 ? ",\n" : "\n]");
			chunks.push(text);
			at += Buffer.byteLength(text);
			offsets.push(at);
		});
		if (list.length === 0) chunks.push("]");
		const text = chunks.join("") + "}\n";
		JSON.parse(text);
		write(name, text, list.length);
		const lookup = lookupFor(list, offsets, Buffer.byteLength(text));
		fs.writeFileSync(path.join(outDir, "lookup", name), JSON.stringify(lookup));
		marketFiles.push({ name, type, stock, list, lookup });
	}
}
const market = encodeMarket({ generatedAt, stores, files: marketFiles, thresholds: rarity.thresholds, queryRules: PUBLISHED_QUERY_RULES });
checkMarket(market, marketFiles);
fs.writeFileSync(path.join(outDir, "market.bin"), market);

// Per store: is the bottle behind a link in stock there? Read by the drop watcher (spirit-tracker-api src/drops/), which has 10 ms of CPU.
const linkRows = index.items.filter((r) => r.url).map((r) => {
	const store = normalizeStoreId(r.storeLabel);
	const sku = keySkuForRow(r);
	const state = isHiddenListing(hiddenSet, store, sku) ? 2 : r.removed ? 0 : 1;
	return { store, url: r.url, name: r.name, price: r.price, state, rarity: rarity.byCanon[canonical(sku)]?.r ?? null };
});
for (const [storeId, file] of storeLinkFiles(linkRows)) {
	const text = JSON.stringify({ version: 1, generatedAt, rareMin: rarity.thresholds.rareMin, hosts: file.hosts, links: file.links });
	fs.writeFileSync(path.join(outDir, "lookup", `store-${storeId}.json`), text);
}
const hot = hotPages(restockable, rarity.thresholds.stapleMax);
if (hot.length === 0) throw new Error("no hot pages: the sell-out history is missing");
fs.writeFileSync(path.join(outDir, "lookup", "hot.json"), JSON.stringify({ version: 1, generatedAt, pages: hot, examples: pickExamples(examples, hot) }));
fs.writeFileSync(path.join(outDir, "index.json"), JSON.stringify({ version: 1, generatedAt, files }));

// The caller documentation, published next to the data it describes.
fs.copyFileSync(new URL("../docs/public-api.md", import.meta.url), path.join(outDir, "README.md"));

for (const f of files) console.log(`${f.path}: ${f.count} entries, ${(f.bytes / 1e6).toFixed(2)} MB`);
console.log(`hot pages: ${hot.length}, first: ${[...new Set(hot.map((h) => h[2]))].slice(0, 8).join("; ")}`);
console.log(`market.bin: ${(market.length / 1e6).toFixed(2)} MB`);
console.log(`in-stock offers without: size ${stats.noSize}, history ${stats.noHistory}, matching history ${stats.historyMismatch}, own history ${stats.sharedSku}`);
