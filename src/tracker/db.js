"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { normalizeSkuKey } = require("../utils/sku");
const { priceToNumber } = require("../utils/price");
const { normalizeBaseUrl } = require("../utils/url");
const { storeIdFromDbPath } = require("../utils/sku_collisions");
const { pickFacts } = require("../utils/bottle_facts");

function ensureDir(dir) {
	fs.mkdirSync(dir, { recursive: true });
}

function dbPathFor(key, baseUrl, dbDir) {
	ensureDir(dbDir);
	const hash = crypto.createHash("sha1").update(String(baseUrl)).digest("hex").slice(0, 8);
	const safeKey = String(key).replace(/[^a-zA-Z0-9_-]+/g, "-");
	return path.join(dbDir, `${safeKey}__${hash}.json`);
}

// THE single derivation of a category's DB path. Both the scanner (via
// buildCategoryContext) and the orphan detector must go through this — they used to
// derive it independently and silently disagreed: the scanner hashed
// normalizeBaseUrl(cat.startUrl) while the orphan detector hashed the RAW cat.startUrl.
// normalizeBaseUrl inserts a "/" before a query string ("/products?x" -> "/products/?x")
// and returns undefined when startUrl is absent, so 88 of 117 categories hashed to a file
// the orphan detector never recognized as expected. Any category that FAILED a run (and so
// was missing from the scanned-file set) then had its whole DB flipped to removed:true,
// showing up as a store-wide fake sellout that "restocked" on the next successful run.
function dbFileForCategory(storeKey, cat, dbDir) {
	return dbPathFor(`${storeKey}__${cat.key}`, normalizeBaseUrl(cat.startUrl), dbDir);
}

function readDb(file) {
	const byUrl = new Map();
	try {
		const txt = fs.readFileSync(file, "utf8");
		const obj = JSON.parse(txt);
		if (obj && Array.isArray(obj.items)) {
			for (const it of obj.items) {
				if (it && typeof it.url === "string" && it.url.startsWith("http")) {
					byUrl.set(it.url, {
						name: String(it.name || ""),
						price: String(it.price || ""),
						sku: String(it.sku || ""),
						url: it.url,
						img: String(it.img || it.image || it.thumb || "").trim(),
						...pickFacts(it),
						removed: Boolean(it.removed),
					});
				}
			}
		}
	} catch {
		// ignore missing or parse errors
	}
	return { byUrl };
}

function writeJsonAtomic(file, obj) {
	ensureDir(path.dirname(file));
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + "\n", "utf8");
	fs.renameSync(tmp, file);
}

// Every push uploads a full copy of each touched file, so a scan that changed nothing must leave its file alone.
// The time of the last scan is in db_last_scraped.json; `updatedAt` is the time of the last change.
function writeDbIfChanged(file, obj) {
	const withoutUpdatedAt = (txt) => txt.replace(/^  "updatedAt": .*\n/m, "");
	if (fs.existsSync(file)) {
		const next = JSON.stringify(obj, null, 2) + "\n";
		if (withoutUpdatedAt(fs.readFileSync(file, "utf8")) === withoutUpdatedAt(next)) return;
	}
	writeJsonAtomic(file, obj);
}

function buildDbObject(ctx, merged, report) {
	const storeLabel = ctx?.store?.name || ctx?.store?.host || "";
	const guarded = report.massRemovalGuards.some((g) => g.dbFile === ctx.dbFile);

	// Preserve createdAt across writes — it's the per-DB-file epoch used by
	// rarity scoring to temper post-epoch sellouts. Each DB file represents a
	// (store, category) page that started being tracked at a specific time;
	// items in a category added later (e.g. gin) should not be considered rare
	// just because they sell out shortly after tracking began for THIS file.
	let createdAt = null;
	let guardedSince = null;
	let guardAlarmedAt = null;
	try {
		const prev = JSON.parse(fs.readFileSync(ctx.dbFile, "utf8"));
		if (prev && typeof prev.createdAt === "string") createdAt = prev.createdAt;
		if (prev && typeof prev.guardedSince === "string") guardedSince = prev.guardedSince;
		if (prev && typeof prev.guardAlarmedAt === "string") guardAlarmedAt = prev.guardAlarmedAt;
	} catch {
		// no prior file or unparseable — fall through to fresh timestamp
	}
	const nowIso = new Date().toISOString();
	if (!createdAt) createdAt = nowIso;
	if (!guardedSince) guardedSince = nowIso;

	return {
		version: 6,
		store: ctx.store.host,
		storeLabel: ctx.store.name,
		category: ctx.cat.key,
		categoryLabel: ctx.cat.label,
		source: ctx.baseUrl,
		createdAt,
		updatedAt: nowIso,
		// Start of the current unbroken run of guarded scans; a clean scan drops both fields (main.js alarms once per run of them).
		...(guarded ? { guardedSince } : {}),
		...(guarded && guardAlarmedAt ? { guardAlarmedAt } : {}),
		count: merged.size,
		items: [...merged.values()]
			.sort((a, b) => (a.name || "").localeCompare(b.name || ""))
			.map((it) => ({
				name: it.name,
				price: it.price || "",
				// IMPORTANT: keep real 6-digit when present; otherwise store stable u:hash(store|url)
				sku: normalizeSkuKey(it.sku, { storeLabel, url: it.url }) || "",
				url: it.url,
				img: String(it.img || "").trim(),
				...pickFacts(it),
				removed: Boolean(it.removed),
			})),
	};
}

function listDbFiles(dbDir) {
	const out = [];
	try {
		for (const ent of fs.readdirSync(dbDir, { withFileTypes: true })) {
			if (!ent.isFile()) continue;
			const name = ent.name || "";
			if (!name.endsWith(".json")) continue;
			out.push(path.join(dbDir, name));
		}
	} catch {
		// ignore
	}
	return out;
}

/**
 * cheapest map is keyed by CANONICAL sku (for report comparisons),
 * but DB rows remain raw/mined skuKey.
 */
function buildCheapestSkuIndexFromAllDbs(dbDir, { skuMap, splits }) {
	const cheapest = new Map(); // canonSku -> { storeLabel, priceNum }

	for (const file of listDbFiles(dbDir)) {
		let obj;
		try {
			obj = JSON.parse(fs.readFileSync(file, "utf8"));
		} catch {
			continue; // ignore parse errors
		}
		const storeLabel = String(obj?.storeLabel || obj?.store || "");
		const storeId = storeIdFromDbPath(file);
		const items = Array.isArray(obj?.items) ? obj.items : [];

		for (const it of items) {
			if (it?.removed) continue;

			const skuKey = normalizeSkuKey(it?.sku || "", { storeLabel, url: it?.url || "" });
			if (!skuKey) continue;
			const key = splits.resolve(storeId, skuKey, it?.url || "");

			const canon =
				skuMap && typeof skuMap.canonicalSku === "function" ? skuMap.canonicalSku(key) : key;

			const p = priceToNumber(it?.price || "");
			if (!Number.isFinite(p) || p <= 0) continue;

			const prev = cheapest.get(canon);
			if (!prev || p < prev.priceNum) cheapest.set(canon, { storeLabel, priceNum: p });
		}
	}

	return cheapest;
}

module.exports = {
	ensureDir,
	dbPathFor,
	dbFileForCategory,
	readDb,
	writeJsonAtomic,
	writeDbIfChanged,
	buildDbObject,
	listDbFiles,
	buildCheapestSkuIndexFromAllDbs,
};
