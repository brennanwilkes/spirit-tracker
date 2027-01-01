#!/usr/bin/env node
"use strict";

// Deploy-time: index.json comes from the last full run, so bring the listings that fast lane commits changed since up to date with data/db.
// Run from a data checkout with viz/data/index.json staged.

const fs = require("fs");
const path = require("path");
const { emailCommitFiles } = require("./lib/email_commits");
const { loadCollisionSplits, storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { pickFacts } = require("../src/utils/bottle_facts");

const INDEX = path.join("viz", "data", "index.json");

const changed = new Map(); // db file -> Map(url -> time it was first seen changing)
const lastLive = new Map(); // `${db file}\0${url}` -> last commit time it was in stock
for (const { relPath, before, after } of emailCommitFiles()) {
	if (!changed.has(relPath)) changed.set(relPath, new Map());
	const urls = changed.get(relPath);
	const was = new Map(before.items.map((it) => [it.url, JSON.stringify(it)]));
	for (const it of after.items) {
		if (!it.removed) lastLive.set(`${relPath}\0${it.url}`, after.updatedAt);
		if (was.get(it.url) !== JSON.stringify(it) && !urls.has(it.url)) urls.set(it.url, after.updatedAt);
	}
}
if (changed.size === 0) {
	console.log("patch_index: no recent fast lane commits");
	process.exit(0);
}

const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
const splits = loadCollisionSplits("data");
const keyOf = (store, category, url) => `${store}\0${category}\0${url}`;
const rows = new Map(index.items.map((it) => [keyOf(it.store, it.category, it.url), it]));
let patched = 0;
let added = 0;
for (const [relPath, urls] of changed) {
	const db = JSON.parse(fs.readFileSync(relPath, "utf8"));
	for (const it of db.items) {
		const seenAt = urls.get(it.url);
		if (seenAt === undefined) continue;
		const sku = splits.resolve(storeIdFromDbPath(relPath), it.sku, it.url);
		const { pageRead, ...facts } = pickFacts(it);
		const old = rows.get(keyOf(db.store, db.category, it.url));
		const row = {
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
			updatedAt: it.removed ? (lastLive.get(`${relPath}\0${it.url}`) ?? old?.updatedAt ?? "") : db.updatedAt,
			firstSeenAt: old?.firstSeenAt || seenAt,
		};
		if (old === undefined) {
			index.items.push(row);
			added++;
		} else {
			if (old.rawSku !== undefined && row.rawSku === undefined) delete old.rawSku;
			Object.assign(old, row);
			patched++;
		}
	}
}
index.count = index.items.length;
index.countLive = index.items.filter((it) => !it.removed).length;
fs.writeFileSync(INDEX, JSON.stringify(index) + "\n");
console.log(`patch_index: ${patched} listings updated, ${added} added`);
