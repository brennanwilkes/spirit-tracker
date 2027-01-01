"use strict";
const { sanitizeName } = require("../utils/text");
const { normalizeSkuKey } = require("../utils/sku");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// iOrders (orders.iorders.online) tenants. The whole menu is one paginated POST; a page holds 300 ITEMS but is
// grouped by category, so a category's items are spread over several pages and the menu is fetched once per run
// (memoised on `ctx.store`) and filtered per category. Verified 2026-12-11: page_size 1000 truncates.
// Required headers: Origin / Referer of the SPA; the body needs the available-slots payload.
// Items have no sku / upc / url: skus are the synthetic `u:` url key and the url is the SPA deep link
// `?item=<id>` (store-internal id, stable). Prices are pre-tax (items carry `applicable_taxes` separately).
const API = "https://api.iorders.online/";
const META = { client: { app_id: "com.iorders.restaurant.customer", app_version: "0.43.4", device_platform: "web" } };
const HEADERS = {
	Origin: "https://orders.iorders.online",
	Referer: "https://orders.iorders.online/",
	"Content-Type": "application/json",
};
const PAGE_SIZE = 300;
const PAGE_HARD_CAP = 40;

async function fetchMenu(ctx, slug) {
	const slotsUrl = `${API}store/available-slots/?${new URLSearchParams({ name: slug, order_mode: "2", meta_data: JSON.stringify(META) })}`;
	const slots = (await ctx.http.fetchJsonWithRetry(slotsUrl, `${ctx.store.key}:slots`, ctx.store.ua, { headers: HEADERS })).json.data;
	const byCategory = new Map();
	let pages = 0;
	for (let page = 1; page <= PAGE_HARD_CAP; page++) {
		const body = JSON.stringify({
			name: slug,
			meta_data: META,
			day: "current_order",
			order_mode: "1",
			included_slots: slots,
			page: String(page),
			page_size: String(PAGE_SIZE),
		});
		const r = (await ctx.http.fetchJsonWithRetry(`${API}store/menu/`, `${ctx.store.key}:menu:p${page}`, ctx.store.ua, {
			method: "POST",
			headers: HEADERS,
			body,
		})).json;
		if (!Array.isArray(r.data)) throw new Error(`${ctx.store.key}: menu page ${page} has no data array`);
		pages++;
		for (const cat of r.data) {
			const list = byCategory.get(cat.title) || [];
			for (const f of cat.foods_displayed_in_menu) list.push(f);
			byCategory.set(cat.title, list);
		}
		if (r.meta_data.pagination.remaining_items === 0) return { byCategory, pages };
	}
	throw new Error(`${ctx.store.key}: menu has more than ${PAGE_HARD_CAP} pages`);
}

function createIordersAdapter({ slug, categoryTitles, allowName = null }) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		if (!ctx.store._iordersMenu) ctx.store._iordersMenu = fetchMenu(ctx, slug);
		const { byCategory, pages } = await ctx.store._iordersMenu;
		const discovered = new Map();
		let soldOut = 0;
		for (const title of categoryTitles) {
			const items = byCategory.get(title);
			if (items === undefined) throw new Error(`${ctx.store.key}: menu has no category ${JSON.stringify(title)}`);
			for (const f of items) {
				if (allowName !== null && !allowName(f.title)) continue;
				if (!f.is_available) {
					soldOut++;
					continue;
				}
				const url = `https://orders.iorders.online/${slug}?item=${f.id}`;
				const priceNum = Number(f.price);
				if (!Number.isFinite(priceNum) || priceNum <= 0) {
					throw new Error(`${ctx.store.key}: bad price ${JSON.stringify(f.price)} for ${url}`);
				}
				discovered.set(url, {
					name: sanitizeName(f.title),
					price: `$${priceNum.toFixed(2)}`,
					url,
					sku: normalizeSkuKey("", { storeLabel: ctx.store.name, url }),
					img: f.image || "",
					...bottleFacts({ text: f.description }),
				});
			}
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | iorders menuPages=${pages} kept=${discovered.size} soldOut=${soldOut}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages });
	};
}

module.exports = { createIordersAdapter };
