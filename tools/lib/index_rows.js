"use strict";

const { loadCollisionSplits, storeIdFromDbPath } = require("../../src/utils/sku_collisions");
const { pickFacts } = require("../../src/utils/bottle_facts");

/** index.json rows for the listings that changed in `files` ([{ relPath, before, after }], oldest first; tools/lib/email_commits.js), as they are
 * now. readDb(relPath) gives a file's current state. updatedAt is missing when a sold-out listing was never seen in stock in these files. */
function changedRows(files, readDb) {
	const changed = new Map(); // db file -> Map(url -> time it was first seen changing)
	const lastLive = new Map(); // `${db file}\0${url}` -> last commit time it was in stock
	for (const { relPath, before, after } of files) {
		if (!changed.has(relPath)) changed.set(relPath, new Map());
		const urls = changed.get(relPath);
		const was = new Map(before.items.map((it) => [it.url, JSON.stringify(it)]));
		for (const it of after.items) {
			if (!it.removed) lastLive.set(`${relPath}\0${it.url}`, after.updatedAt);
			if (was.get(it.url) !== JSON.stringify(it) && !urls.has(it.url)) urls.set(it.url, after.updatedAt);
		}
	}
	const splits = loadCollisionSplits("data");
	const rows = [];
	for (const [relPath, urls] of changed) {
		const db = readDb(relPath);
		for (const it of db.items) {
			const seenAt = urls.get(it.url);
			if (seenAt === undefined) continue;
			const sku = splits.resolve(storeIdFromDbPath(relPath), it.sku, it.url);
			const { pageRead, ...facts } = pickFacts(it);
			const updatedAt = it.removed ? lastLive.get(`${relPath}\0${it.url}`) : db.updatedAt;
			rows.push({
				sku,
				...(sku !== it.sku ? { rawSku: it.sku } : {}),
				name: it.name,
				price: it.price,
				url: it.url,
				img: it.img,
				...facts,
				removed: it.removed,
				store: db.store,
				storeLabel: db.storeLabel,
				category: db.category,
				categoryLabel: db.categoryLabel,
				...(updatedAt !== undefined ? { updatedAt } : {}),
				firstSeenAt: seenAt,
			});
		}
	}
	return rows;
}

module.exports = { changedRows };
