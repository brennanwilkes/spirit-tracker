// src/platforms/barnet_network.js
"use strict";

// Platform adapter for Barnet Network storefronts. Used by the config-only Barnet stores
// (High Point BWS, New District, Silver Springs, John B, ...) and by multi-location chains.
// arc.js / vintagespirits.js predate it and keep their own scan loops (they share only the
// row helpers in utils/barnet.js); ARC's completeness re-sweep lives here too, so every
// store on this adapter gets it.
//
// Store config: `host` + `shopId` for one location, or `locations: [{ host, shopId, category? }]`
// for a chain (ONE store key over several shops, merged by sku; order matters, see mergeChain).

const { padLeft, padRight } = require("../utils/string");
const { kbStr, secStr, pageStr } = require("../utils/format");
const { barnetItemToTracked, buildBarnetApiUrl, fetchBarnetPage } = require("../utils/barnet");
const { avoidMassRemoval } = require("../tracker/merge");
const { FACT_KEYS } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

const _barnetRawCache = new Map(); // host|shopId|groups|sub|sortBy -> Promise<{items, pages, aborted}>

async function fetchAllBarnetItems(ctx, loc, group, subCategory, sortBy) {
	const items = [];
	const maxPagesCap = ctx.config.maxPages === null ? 5000 : ctx.config.maxPages;
	const hardCap = Math.min(5000, Math.max(1, maxPagesCap));
	const referer = loc.host === ctx.store.host ? ctx.cat.startUrl : `https://${loc.host}/products`;
	const tag = `${ctx.store.key}:api:${ctx.cat.key}:${loc.shopId}`;
	const fetchPage = function (page, sort, label) {
		return fetchBarnetPage(ctx, buildBarnetApiUrl(loc.host, loc.shopId, group, subCategory, page, sort), `${tag}:${label}`, {
			method: "GET",
			headers: { Accept: "application/json, */*", "X-Requested-With": "XMLHttpRequest", Referer: referer },
		});
	};

	let pages = 0;
	let aborted = false;
	let pageSize = 0;
	let stagnant = 0;
	let apiItemsCount = 0;
	let apiPages = 0;
	const seen = new Set();
	const rawIds = new Set(); // every row id the API handed us, pre any filter

	for (let page = 1; page <= hardCap; page++) {
		let r;
		try {
			r = await fetchPage(page, sortBy, `p${page}`);
		} catch (e) {
			if (e.fillerPage) throw e;
			ctx.logger.warn(`${ctx.catPrefixOut} | Barnet ${loc.shopId} API page ${page} failed: ${e?.message || e}`);
			aborted = true;
			break;
		}

		const arr = Array.isArray(r?.json?.items) ? r.json.items : [];
		pages++;
		const pag = r?.json?.paginator;
		if (pag) {
			if (Number.isFinite(Number(pag.items_count))) apiItemsCount = Number(pag.items_count);
			if (Number.isFinite(Number(pag.pages))) apiPages = Number(pag.pages);
		}
		const rawCount = arr.length;
		if (!rawCount) break;
		if (!pageSize) pageSize = rawCount;

		const fp = arr.map((p) => `${p?.id || ""}:${p?.url || ""}`).sort().join("|");
		if (fp && seen.has(fp)) break;
		if (fp) seen.add(fp);

		const before = rawIds.size;
		for (const p of arr) rawIds.add(String(p.id));
		items.push(...arr);

		if (pageSize && rawCount < pageSize) break;
		if (rawIds.size === before) stagnant++;
		else stagnant = 0;
		if (stagnant >= 2) break;
	}

	// Completeness net (ARC amendment, src/CLAUDE.md): LIMIT/OFFSET re-runs ORDER BY per request,
	// so rows tied on the sort key swap between requests and one is silently skipped (a fake
	// sellout). The skip is deterministic per sort order, so re-sweep with a DIFFERENT sort, which
	// can only ADD rows the API actually serves. Deliberately no "preserve unseen listings".
	const resweepSort = sortBy === "price_asc" ? "name_asc" : "price_asc";
	if (ctx.config.maxPages === null && !aborted && apiItemsCount > 0 && apiPages > 0 && rawIds.size < apiItemsCount) {
		const reCap = Math.min(apiPages, hardCap);
		ctx.logger.warn(
			`${ctx.catPrefixOut} | Barnet ${loc.shopId} sweep incomplete: ${rawIds.size}/${apiItemsCount} rows; re-sweeping ${reCap} page(s) as ${resweepSort}.`,
		);
		for (let page = 1; page <= reCap && rawIds.size < apiItemsCount; page++) {
			const r = await fetchPage(page, resweepSort, `resweep:p${page}`);
			for (const p of Array.isArray(r?.json?.items) ? r.json.items : []) {
				if (rawIds.has(String(p.id))) continue;
				rawIds.add(String(p.id));
				items.push(p);
			}
			pages++;
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | Barnet ${loc.shopId} after re-sweep: ${rawIds.size}/${apiItemsCount} rows`);
	}

	return { items, pages, aborted };
}

// Chain merge. `candidatesBySku`: sku -> [{ locIdx, item }] with at most one in-stock row per location.
//  - In stock if ANY location has it (a candidate exists at all).
//  - Price = the LOWEST in-stock price at any location (owner 2026-10-21: each shop's price is real there, so the
//    chain shows the best one, one-shop sales included; the pinned url below may open a dearer shop). name/img
//    from the first location (config order) carrying that price.
//  - URL must not depend on which locations are in stock (merge.js keys by url, so a url that
//    hops between locations reads as migrations and phantom churn, and many Barnet shops drop
//    out-of-stock rows from the feed entirely). So it is PINNED: reuse the url this sku already
//    holds in prevDb (an active record wins over a removed one, then the smallest url), even when
//    that location is currently out of stock or absent. Only a sku never seen on this chain takes
//    the url of the first in-stock location in config order. A pin is used only if its host is
//    still one of the chain's hosts.
function mergeChain(locations, prevDb, candidatesBySku) {
	const hosts = new Set();
	for (const loc of locations) hosts.add(loc.host);
	const pinBySku = new Map();
	for (const [url, it] of prevDb.byUrl.entries()) {
		if (!hosts.has(new URL(url).host)) continue;
		const removed = it.removed === true;
		const cur = pinBySku.get(it.sku);
		if (!cur || (cur.removed && !removed) || (cur.removed === removed && url < cur.url)) pinBySku.set(it.sku, { url, removed });
	}

	const discovered = new Map();
	for (const [sku, cands] of candidatesBySku.entries()) {
		cands.sort(function (a, b) {
			return a.locIdx - b.locIdx;
		});
		let rep = cands[0];
		let bestPrice = null;
		for (const c of cands) {
			if (c.item.price === "") continue;
			const n = Number(c.item.price.replace(/[^0-9.]/g, ""));
			if (bestPrice === null || n < bestPrice) {
				bestPrice = n;
				rep = c;
			}
		}
		let img = rep.item.img;
		for (let i = 0; !img && i < cands.length; i++) img = cands[i].item.img;
		const pin = pinBySku.get(sku);
		const url = pin ? pin.url : cands[0].item.url;
		const facts = {};
		for (const k of FACT_KEYS) {
			const holder = [rep, ...cands].find((c) => c.item[k] !== undefined);
			if (holder) facts[k] = holder.item[k];
		}
		discovered.set(url, { name: rep.item.name, price: rep.item.price, url, sku: rep.item.sku, img, ...facts });
	}
	return discovered;
}

/**
 * createBarnetAdapter
 *
 * opts:
 *  - category: string | string[] (Barnet `category` param = the shop's group_name, matched
 *      case-sensitively and exactly: "SPIRITS", "SPIRIT" and "Spirit" are different groups and
 *      one shop can carry several; pass them all). A `locations[i].category` overrides it.
 *  - subCategory: string (Barnet `sub_category` param = category_name, case-sensitive). Server-side
 *      filter. NOTE: on some shops sub_category=WHISKEY undercounts (scotch/world
 *      whisky carry category_name=WHISKEY but a different sub_category): use allowItem then.
 *  - onHandOnly: in stock = on_hand > 0, ignoring available_for_sale (a shop whose web-sales switch is off
 *      for every row, e.g. LightHouse Bay). Throws on a row without on_hand.
 *  - allowItem: (rawItem) => boolean. Client-side classification of the fetched rows. Without
 *      subCategory the whole group is fetched once per run (shared cache) and every category
 *      filters it; with subCategory the server narrows first and allowItem refines the rest.
 *  - sortBy: string (default "price_desc"; use "name_asc" on catalogs with price ties)
 *  - itemName: (name) => string. Rewrites each tracked name; single-shop stores only (Sapperton's trailing " skip").
 *  - extraItems: async (ctx, webRows, prevDb) => ({ items, error }). Adds tracked items from a second source that
 *      the web shop leaves out (utils/arc_finder.js). With `error` set the scan is saved, then the category fails.
 *      Single-shop stores only; skipped under --maxPages, where the web rows are incomplete on purpose.
 *  - itemUrl: (url) => string. Rewrites each tracked url (a shop whose feed points at a dead own
 *      domain). Single-shop stores only: a chain's url pin is keyed to its locations' hosts.
 */
function createBarnetAdapter(opts) {
	const {
		category = "",
		subCategory = "",
		allowItem = null,
		sortBy = "price_desc",
		itemUrl = null,
		onHandOnly = false,
		itemName = null,
		extraItems = null,
	} = opts || {};

	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();

		const sub = String(subCategory).trim();
		const useClientFilter = typeof allowItem === "function";
		if (!sub && !useClientFilter) {
			throw new Error(`${ctx.store.key}/${ctx.cat.key}: Barnet adapter needs subCategory or allowItem`);
		}

		const locations = ctx.store.locations || [{ host: ctx.store.host, shopId: ctx.store.shopId }];
		if ((itemUrl || itemName || extraItems) && locations.length > 1) {
			throw new Error(`${ctx.store.key}: itemUrl / itemName / extraItems are for single-shop stores`);
		}
		const raws = await Promise.all(
			locations.map(async function (loc) {
				const groups = [].concat(loc.category !== undefined ? loc.category : category).map((g) => String(g).trim());
				const key = `${loc.host}|${loc.shopId}|${groups.join("+")}|${sub}|${sortBy}`;
				let p = _barnetRawCache.get(key);
				if (!p) {
					p = (async function () {
						try {
							await ctx.http.fetchTextWithRetry(
								loc.host === ctx.store.host ? ctx.cat.startUrl : `https://${loc.host}/`,
								`${ctx.store.key}:warm:${ctx.cat.key}:${loc.shopId}`,
								ctx.store.ua,
							);
						} catch (_) {}
						const merged = { items: [], pages: 0, aborted: false };
						for (const group of groups) {
							const r = await fetchAllBarnetItems(ctx, loc, group, sub, sortBy);
							merged.items.push(...r.items);
							merged.pages += r.pages;
							merged.aborted = merged.aborted || r.aborted;
						}
						return merged;
					})();
					_barnetRawCache.set(key, p);
				}
				return await p;
			}),
		);

		const totalPages = raws.reduce((n, r) => n + r.pages, 0);
		const totalRaw = raws.reduce((n, r) => n + r.items.length, 0);
		const aborted = raws.some((r) => r.aborted);
		let discovered;
		let extraError = null;

		if (locations.length === 1) {
			discovered = new Map();
			for (const p of raws[0].items) {
				if (useClientFilter && !allowItem(p)) continue;
				const it = barnetItemToTracked(p, ctx, onHandOnly);
				if (!it) continue;
				if (itemUrl) it.url = itemUrl(it.url);
				if (itemName) it.name = itemName(it.name);
				discovered.set(it.url, it);
			}
			if (extraItems && ctx.config.maxPages === null) {
				if (aborted) throw new Error(`${ctx.store.key}/${ctx.cat.key}: web shop sweep failed midway; cannot tell what it leaves out`);
				const extra = await extraItems(ctx, raws[0].items, prevDb);
				for (const it of extra.items) discovered.set(it.url, it);
				extraError = extra.error;
			}
		} else {
			if (aborted) {
				// A location missing from the merge would read as a sellout of everything only it stocks.
				throw new Error(`${ctx.store.key}/${ctx.cat.key}: a chain location failed mid-sweep; refusing a partial merge`);
			}
			// A location can go empty with HTTP 200 (Mid Island 402: 1442 rows -> 1, 2026-10-17); the central
			// guard sees only the merged total. Raw rows, pre-filter: a shop with no gin is not an outage.
			const empty = locations.filter((loc, i) => raws[i].items.length === 0).map((loc) => loc.shopId);
			if (empty.length) {
				throw new Error(`${ctx.store.key}/${ctx.cat.key}: chain location(s) ${empty.join(", ")} returned 0 rows; refusing a merge without them`);
			}
			const candidatesBySku = new Map();
			for (let i = 0; i < locations.length; i++) {
				const locCtx = { store: { host: locations[i].host, name: ctx.store.name } };
				const perSku = new Map();
				for (const p of raws[i].items) {
					if (useClientFilter && !allowItem(p)) continue;
					const it = barnetItemToTracked(p, locCtx, onHandOnly);
					if (!it) continue;
					const key = it.sku || it.url;
					const cur = perSku.get(key);
					if (
						!cur ||
						(it.price !== "" &&
							(cur.price === "" || Number(it.price.replace(/[^0-9.]/g, "")) < Number(cur.price.replace(/[^0-9.]/g, ""))))
					)
						perSku.set(key, it);
				}
				for (const [key, it] of perSku.entries()) {
					let list = candidatesBySku.get(key);
					if (!list) candidatesBySku.set(key, (list = []));
					list.push({ locIdx: i, item: it });
				}
			}
			discovered = mergeChain(locations, prevDb, candidatesBySku);
		}

		ctx.logger.ok(
			`${ctx.catPrefixOut} | Barnet locations=${locations.length} pages=${pageStr(totalPages, totalPages)} raw=${padLeft(totalRaw, 4)} kept=${padLeft(discovered.size, 4)} | ${padRight(ctx.http.inflightStr(), 11)} | ${secStr(Date.now() - t0)} | ${kbStr(0)}`,
		);

		if (aborted) {
			avoidMassRemoval(prevDb, discovered, ctx, `api pages=${totalPages} sub=${sub || "(client)"}`, report);
		}

		const { merged, metaChangedItems } = finalizeCategoryScan(ctx, prevDb, discovered, report, {
			t0,
			scannedPages: Math.max(1, totalPages),
		});
		ctx.logger.ok(`${ctx.catPrefixOut} | DB saved: ${ctx.logger.dim(ctx.dbFile)} (${merged.size} items)`);
		report.totals.metaChangedCount += metaChangedItems.length;
		if (extraError) throw extraError;
	};
}

module.exports = { createBarnetAdapter, fetchAllBarnetItems, mergeChain };
