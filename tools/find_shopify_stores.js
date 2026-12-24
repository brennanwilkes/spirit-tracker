#!/usr/bin/env node
"use strict";
// Hand-run, read-only: asks each Shopify shop where it is, then saves the catalogue of those in the wanted provinces.
// For shops that refuse our home connection. Run on CI by .github/workflows/find_shopify_stores.yaml.
//   HOSTS="a.ca b.com" PROVINCES="Alberta,British Columbia" node tools/find_shopify_stores.js <out dir>

const fs = require("fs");
const path = require("path");
const { setTimeout: sleep } = require("timers/promises");

const UA = fs
	.readFileSync(path.join(__dirname, "../src/main.js"), "utf8")
	.match(/^const DEFAULT_UA = "([^"]+)"/m)[1];
// All Shopify shops share one rate limit per visitor address, so: one at a time, and stop when it keeps refusing.
const PAUSE_MS = 2500;
const REFUSED_WAIT_MS = 90000;
const MAX_REFUSED_IN_A_ROW = 5;

let refusedInARow = 0;

async function getJson(url) {
	await sleep(PAUSE_MS);
	const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(25000) });
	if (res.status === 429) {
		refusedInARow++;
		await sleep(REFUSED_WAIT_MS);
		throw new Error("429");
	}
	refusedInARow = 0;
	if (!res.ok) throw new Error(String(res.status));
	return res.json();
}

async function readCatalog(host) {
	const products = [];
	for (let page = 1; ; page++) {
		const batch = (await getJson(`https://${host}/products.json?limit=250&page=${page}`)).products;
		products.push(...batch);
		if (batch.length < 250) return products;
	}
}

async function main() {
	const dir = process.argv[2];
	if (!dir) throw new Error("Usage: find_shopify_stores.js <out dir>");
	const hosts = [...new Set(process.env.HOSTS.split(/[\s,]+/).filter(Boolean))];
	const bad = hosts.filter((h) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h));
	if (!hosts.length || bad.length) throw new Error(`No hosts, or not a host name: ${bad.join(" ")}`);
	const wanted = new Set(process.env.PROVINCES.split(",").map((p) => p.trim().toLowerCase()));
	fs.mkdirSync(dir, { recursive: true });

	const shops = {};
	for (const host of hosts) {
		if (refusedInARow >= MAX_REFUSED_IN_A_ROW) {
			console.log(`STOPPED: refused ${refusedInARow} times in a row`);
			break;
		}
		try {
			const meta = await getJson(`https://${host}/meta.json`);
			shops[host] = meta;
			if (meta.country !== "CA") continue;
			const where = `${host.padEnd(40)} ${meta.name} | ${meta.city}, ${meta.province} | ${meta.published_products_count} products`;
			if (!wanted.has(String(meta.province).toLowerCase())) {
				console.log(`OTHER ${where}`);
				continue;
			}
			const products = await readCatalog(host);
			fs.writeFileSync(path.join(dir, `${host}.json`), JSON.stringify(products));
			console.log(`READ  ${where}, ${products.length} saved`);
		} catch (err) {
			const reason = `${err.name === "Error" ? "" : `${err.name} `}${err.message}`.slice(0, 120);
			console.log(`FAIL  ${host.padEnd(40)} ${reason}`);
			if (!shops[host]) shops[host] = { error: reason };
		}
		fs.writeFileSync(path.join(dir, "_shops.json"), JSON.stringify(shops, null, 1));
	}
	fs.writeFileSync(path.join(dir, "_shops.json"), JSON.stringify(shops, null, 1));
	console.log(`Asked ${Object.keys(shops).length} of ${hosts.length} shops`);
}

main();
