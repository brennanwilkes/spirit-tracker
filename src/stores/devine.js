"use strict";
const { sanitizeName } = require("../utils/text");
const { removeGst } = require("../utils/price");
const { normalizeCspc, normalizeSkuKey } = require("../utils/sku");
const { barnetSpiritKind } = require("../utils/barnet_spirits");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// deVine Wines (devinewines.ca, AB): bespoke Angular + Java app. `/products/list?page=0&size=5000` returns every
// product (1,417 on 2026-12-11) as {id, active, cspc, displayNameLineOne, displayNameLineTwo}; LineTwo starts with the
// category ("Spirits - Single Malt Scotch $91.99 (700mL)"). Whisky = the whisky categories plus the six plain
// `Spirits` rows judged by name; rum = `Spirits - Rum`, gin = `Spirits - Gin` (cachaca, liqueurs, sake, brandy are
// skipped). Stock / price need one detail GET per product (`/products/<id>`, ~60 per run, one shared fetch per id):
// `inStock`, `webPrice` (cents). The FAQ says prices include
// GST, so the 5% is taken off. Sku = `cspc` (13 are 4-digit, 11 5-digit, 36 7-digit: `id:`).
// The product page is `/products/?productId=<id>`; the name is LineOne minus its trailing "(Region, Country)" + `bottleSize` (`cartDisplayName` is null or generic: "Craigellachie null").
const HOST = "devinewines.ca";
const WHISKY_CAT = /^Spirits - (?:Single Malt Scotch|Whisky - |Whiskey - |Bourbon)/;

let listPromise = null;
const details = new Map();

function fetchList(ctx) {
	if (listPromise) return listPromise;
	listPromise = (async () => {
		const { json } = await ctx.http.fetchJsonWithRetry(`https://${HOST}/products/list?page=0&size=5000`, `${ctx.store.key}:list`, ctx.store.ua);
		if (!json || !Array.isArray(json.content) || json.content.length !== json.total) {
			throw new Error(`${ctx.store.key}: list returned ${json && json.content && json.content.length} of ${json && json.total}`);
		}
		return json.content;
	})();
	listPromise.catch(() => {
		listPromise = null;
	});
	return listPromise;
}

function kindOf(row) {
	const cat = /^(.*?) \$/.exec(row.displayNameLineTwo);
	if (!cat) throw new Error(`devine: no category in "${row.displayNameLineTwo}" (id ${row.id})`);
	const c = cat[1];
	if (WHISKY_CAT.test(c)) return "whisky";
	if (c === "Spirits - Rum") return "rum";
	if (c === "Spirits - Gin") return "gin";
	if (c === "Spirits") return barnetSpiritKind({ category_name: "", description: row.displayNameLineOne });
	return null;
}

function scan(kind) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const rows = await fetchList(ctx);
		const discovered = new Map();
		let ofKind = 0;
		for (const row of rows) {
			if (row.active !== true || kindOf(row) !== kind) continue;
			ofKind++;
			if (!details.has(row.id)) {
				details.set(row.id, ctx.http.fetchJsonWithRetry(`https://${HOST}/products/${row.id}`, `${ctx.store.key}:${row.id}`, ctx.store.ua));
			}
			const { json: d } = await details.get(row.id);
			if (d.inStock !== true) continue;
			const url = `https://${HOST}/products/?productId=${row.id}`;
			const raw = String(d.cspc).trim();
			const cspc = normalizeCspc(raw);
			const sku = cspc ? cspc : /^\d{1,11}$/.test(raw) ? `id:${raw}` : normalizeSkuKey("", { storeLabel: ctx.store.name, url });
			discovered.set(url, {
				name: sanitizeName(`${row.displayNameLineOne.replace(/ \([^()]*\)$/, "")} ${d.bottleSize}`),
				price: removeGst(`$${(Number(d.webPrice) / 100).toFixed(2)}`),
				url,
				sku,
				img: d.hasImage ? `https://${HOST}/${d.image}` : "",
				...bottleFacts({ size: d.bottleSize, abv: d.alcohol, upc: d.upc, text: d.description }),
			});
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | devine listed=${rows.length} ofKind=${ofKind} kept=${discovered.size}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: 1 + ofKind });
	};
}

function createStore(defaultUa) {
	return {
		key: "devine",
		region: "AB",
		name: "deVine Wines",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 1000,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky") },
			{ key: "rum", label: "Rum", _scan: scan("rum") },
			{ key: "gin", label: "Gin", _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
