#!/usr/bin/env node
// node tools/apply_sightings.mjs <store key>   (sightings as JSON in $SIGHTINGS; run from the data worktree)
//
// Writes bottles the drop watcher (spirit-tracker-api src/drops/) saw in stock into the store's data/db files, before any scan of the store:
// a drop can be gone in three minutes. It only adds or restores the listings it is given; the store scan that follows corrects the rest.
// Sightings: [{ url, title, price: "189.99", sku, id, image, about, at }], all from a Shopify product page.
// Prints one line per bottle for the commit message. Exit 3 = nothing to write.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { linkKey } from "./lib/store_links.mjs";
import { resolveItemSpiritTypes } from "../viz/app/spirit_types.js";

const require = createRequire(import.meta.url);
const { createStores } = require("../src/stores");
const { resolveShopifyProductSku, priceFromShopifyDollarsStr } = require("../src/platforms/shopify_collection");
const { listDbFiles, writeJsonAtomic } = require("../src/tracker/db");
const { storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { isNonSpiritName } = require("../src/utils/nonspirit_names");
const { removeGst } = require("../src/utils/price");

const key = process.argv[2];
const store = createStores({ defaultUa: "" }).find((s) => s.key === key);
if (store === undefined) throw new Error(`no store with key ${JSON.stringify(key)}`);
const sightings = JSON.parse(process.env.SIGHTINGS);

const shelves = listDbFiles(path.join("data", "db"))
	.filter((f) => storeIdFromDbPath(f) === key)
	.map((file) => ({ file, db: JSON.parse(fs.readFileSync(file, "utf8")), changed: false }));
if (shelves.length === 0) throw new Error(`no data/db files for ${key}`);

const bare = (host) => host.replace(/^www\./, "");

function shelfFor(type) {
	const onShelf = ({ db }) => db.items.filter((it) => !it.removed && resolveItemSpiritTypes(db.category, it.url, it.name)?.includes(type)).length;
	return shelves.map((s) => [onShelf(s), s]).sort((a, b) => b[0] - a[0])[0][1];
}

for (const s of sightings) {
	for (const field of ["url", "title", "price", "at"]) if (typeof s[field] !== "string" || s[field] === "") throw new Error(`sighting without ${field}: ${JSON.stringify(s)}`);
	if (bare(new URL(s.url).hostname) !== bare(store.host)) throw new Error(`${s.url} is not on ${store.host}`);
	let price = priceFromShopifyDollarsStr(s.price);
	if (store.gstIncluded) price = removeGst(price);

	const wanted = linkKey(s.url);
	const rows = shelves.flatMap((shelf) => shelf.db.items.filter((it) => linkKey(it.url) === wanted).map((it) => ({ shelf, it })));
	let shelf;
	let it;
	if (rows.some((r) => !r.it.removed)) {
		console.error(`already in stock in our data: ${s.title}`);
		continue;
	}
	if (rows.length > 0) {
		({ shelf, it } = rows[0]);
		Object.assign(it, { price, removed: false });
	} else {
		// The title first, then the shop's own type and tags, then its description, which may name casks of other spirits.
		const about = (s.about ?? "").split(" | ");
		const types = [s.title, about.slice(0, 2).join(" "), about.slice(2).join(" ")].map((text) => resolveItemSpiritTypes("", s.url, text)).find((t) => t !== null) ?? null;
		if (isNonSpiritName(s.title) || types === null) {
			console.error(`not a whisky, rum or gin as far as its page says, left to the store scan: ${s.title}`);
			continue;
		}
		shelf = shelfFor(types[0]);
		const url = `${new URL(shelf.db.items[0].url).origin}/products/${new URL(s.url).pathname.split("/products/")[1].replace(/\/+$/, "")}`;
		const product = { id: s.id, images: s.image ? [s.image] : [] };
		it = { name: s.title, price, sku: resolveShopifyProductSku(product, { sku: s.sku }, url, { store }), url, img: s.image ?? "", removed: false };
		shelf.db.items.push(it);
	}
	shelf.changed = true;
	if (Date.parse(s.at) > Date.parse(shelf.db.updatedAt)) shelf.db.updatedAt = s.at;
	console.log(`seen: ${s.at} ${price} ${it.name} (${it.sku}) ${it.url}`);
}

const changed = shelves.filter((s) => s.changed);
for (const { file, db } of changed) {
	db.items.sort((a, b) => a.name.localeCompare(b.name));
	db.count = db.items.length;
	writeJsonAtomic(file, db);
}
if (changed.length === 0) process.exit(3);
