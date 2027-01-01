#!/usr/bin/env node
/* Which Alberta stores the wholesaler's public site, Liquor Connect, lists for a product code. run_daily.sh runs it in the nightly big
 * run. tools/build_store_status.mjs compares the answers with what the stores list, for the "?" on the site.
 *
 *   node tools/pull_liquor_connect.mjs [data-dir]      (default: data)
 *
 * Writes <data-dir>/liquor_connect.json: product code -> [day, number of outlets, [ids of our stores among them]].
 * Codes are a sample of every larger Alberta store's shelf, picked by hash, so it stays the same from night to night and stores share
 * codes. An answer is asked again after REFRESH_DAYS, about 40 requests a night. How each store is named there: `liquorConnect` in
 * viz/app/stores.js.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { STORES, normalizeStoreId } from "../viz/app/stores.js";

const REFRESH_DAYS = 30;
const SAMPLE = 80; // codes per store
const MIN_LISTINGS = 150;
const MAX_A_NIGHT = 120;
const BUDGET_MS = 90000;

const dataDir = process.argv[2] ?? "data";
const outFile = path.join(dataDir, "liquor_connect.json");
// Answers of 2027-01-01, for the first run only.
const seed = new URL("./lib/liquor_connect_seed.json", import.meta.url);
const known = JSON.parse(fs.readFileSync(fs.existsSync(outFile) ? outFile : seed, "utf8"));

const today = new Date().toISOString().slice(0, 10);
const ageDays = (day) => (Date.parse(today) - Date.parse(day)) / 864e5;
const hash = (s) => crypto.createHash("md5").update(s).digest("hex");

const alberta = STORES.filter((s) => s.region === "ab");
const codes = new Map(alberta.map((s) => [s.id, new Set()]));
for (const name of fs.readdirSync(path.join(dataDir, "db")).filter((f) => f.endsWith(".json"))) {
	const db = JSON.parse(fs.readFileSync(path.join(dataDir, "db", name), "utf8"));
	const mine = codes.get(normalizeStoreId(db.storeLabel));
	if (mine === undefined) continue;
	for (const it of db.items) if (!it.removed && /^\d{6}$/.test(it.sku)) mine.add(it.sku);
}
const sample = new Set();
for (const mine of codes.values()) {
	if (mine.size < MIN_LISTINGS) continue;
	for (const code of [...mine].sort((a, b) => (hash(a) < hash(b) ? -1 : 1)).slice(0, SAMPLE)) sample.add(code);
}

async function ask(code) {
	const res = await fetch(`https://appapi.liquorconnect.com/odata/Products(${Number(code)})/Suppliers?%24top=2000&%24select=Number,Name`, {
		headers: { Origin: "https://www.liquorconnect.com", "User-Agent": "Mozilla/5.0" },
		signal: AbortSignal.timeout(20000),
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const outlets = (await res.json()).value;
	const ids = alberta.filter((s) => s.liquorConnect.some((start) => outlets.some((o) => o.Name.trim().startsWith(start)))).map((s) => s.id);
	return [today, new Set(outlets.map((o) => o.Number)).size, ids];
}

const answers = Object.fromEntries([...sample].filter((c) => known[c] !== undefined).map((c) => [c, known[c]]));
const due = [...sample]
	.filter((c) => answers[c] === undefined || ageDays(answers[c][0]) >= REFRESH_DAYS)
	.sort((a, b) => (answers[a]?.[0] ?? "").localeCompare(answers[b]?.[0] ?? ""))
	.slice(0, MAX_A_NIGHT);
const deadline = Date.now() + BUDGET_MS;
let done = 0;
try {
	for (const code of due) {
		if (Date.now() > deadline) break;
		answers[code] = await ask(code);
		done++;
		await new Promise((r) => setTimeout(r, 200));
	}
} catch (err) {
	console.warn(`WARN: Liquor Connect stopped answering after ${done} of ${due.length}: ${err.message}`);
}
console.log(`Liquor Connect: ${done} asked, ${Object.keys(answers).length} of ${sample.size} answered`);

const lines = Object.keys(answers).sort().map((c) => `\t"${c}": ${JSON.stringify(answers[c])}`);
fs.writeFileSync(outFile, `{\n${lines.join(",\n")}\n}\n`);
