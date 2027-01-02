#!/usr/bin/env node
/* One small question per Barnet shop: how many spirits do you list? A number that went up means something came in: most of these shops drop a bottle
 * from the list when it sells out. At the few that keep it listed, only new products show. Run every 15 minutes by .github/workflows/hot_pages.yaml; tools/hot_finds.mjs then scans that shop.
 *
 *   node tools/check_stock_counts.mjs --memory <counts.json> [--only <store,store>]
 *
 * Which list to ask about comes from the store's own scraper: it is run with a client that answers nothing, and its first requests are noted.
 * memory: { store: { next, counts: { question: number }, scanAfter } }. A bottle that arrives while another sells out between two looks
 * is not noticed here; the normal scrape finds it. */
import fs from "node:fs";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";

const require = createRequire(import.meta.url);
const { createStores } = require("../src/stores");
const { createHttpClient } = require("../src/core/http.js");
const { buildCategoryContext, discoverAndScanCategory } = require("../src/tracker/category_scan");
const { readDb } = require("../src/tracker/db");

const PACE = 4 * 60_000; // 15 requests an hour at most, as in check_hot_pages.mjs
const MAX_QUESTIONS = 4; // more would not fit in every run
const SCAN_GAP = 30 * 60_000;
const AFTER_REFUSAL = 3600_000;

const quiet = { ok() {}, warn() {}, info() {}, dim: (s) => s, color: (s) => s };

/** The product lists a store's scraper reads, whole groups instead of one list per kind. [] = not a Barnet shop. */
export async function questionsOf(store) {
	const asked = new Set();
	const note = async (url) => {
		const u = new URL(url);
		if (/^\/api\/shop\/[^/]+\/products$/.test(u.pathname)) {
			u.searchParams.set("sub_category", "");
			u.searchParams.set("p", "1");
			u.searchParams.set("sort_by", "name_asc");
			u.searchParams.delete("_dc");
			asked.add(u.toString());
		}
		throw new Error("only noting what it asks");
	};
	const http = { fetchJsonWithRetry: note, fetchTextWithRetry: note, fetchWithRetry: note, inflightStr: () => "" };
	const config = { dbDir: "no-database", maxPages: null, concurrency: 1, staggerMs: 0, discoveryGuess: 1, discoveryStep: 1 };
	for (const cat of store.categories) {
		const ctx = { ...buildCategoryContext(store, cat, () => "", config), config, logger: quiet, http, takeDiscovered() {} };
		await discoverAndScanCategory(ctx, readDb(ctx.dbFile), { failedCategories: [], massRemovalGuards: [], totals: {} }).catch(() => {});
	}
	return [...asked];
}

/** What to do with this look. `m` is the store's memory and is updated. Returns true when the shop has to be scanned. */
export function judge(m, answers, now) {
	m.counts ??= {};
	const more = answers.some((a) => m.counts[a.question] !== undefined && a.count > m.counts[a.question]);
	if (more && m.scanAfter > now) return false; // the old numbers stay, so the next look asks for the scan
	for (const a of answers) m.counts[a.question] = a.count;
	if (more) m.scanAfter = now + SCAN_GAP;
	return more;
}

async function main() {
	const { values } = parseArgs({ options: { memory: { type: "string" }, only: { type: "string", default: "" } } });
	if (values.memory === undefined) throw new Error("usage: node tools/check_stock_counts.mjs --memory <counts.json> [--only <store,store>]");
	const memory = fs.existsSync(values.memory) ? JSON.parse(fs.readFileSync(values.memory, "utf8")) : {};
	const only = new Set(values.only.split(",").filter(Boolean));
	const http = createHttpClient({ maxRetries: 1, timeoutMs: 15_000, defaultUa: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Safari/537.36", logger: null });
	const stores = createStores({ defaultUa: "" }).filter((s) => only.size === 0 || only.has(s.key));
	let asked = 0;
	let refused = 0;
	await Promise.all(
		stores.map(async (store) => {
			const m = memory[store.key] ?? {};
			if (m.next > Date.now()) return;
			const questions = await questionsOf(store);
			if (questions.length === 0) return;
			memory[store.key] = m;
			if (questions.length > MAX_QUESTIONS) {
				console.log(`${store.key}: not asked, it has ${questions.length} lists`);
				return;
			}
			const answers = [];
			try {
				for (const question of questions) {
					asked++;
					const { json } = await http.fetchJsonWithRetry(question, store.key, undefined, { headers: { Accept: "application/json, */*", "X-Requested-With": "XMLHttpRequest", Referer: `${new URL(question).origin}/` } });
					const count = Number(json?.paginator?.items_count);
					// An outage answers with an empty list; the shop coming back must not look like a delivery.
					if (!Number.isInteger(count) || count === 0) throw new Error("no count in the answer");
					answers.push({ question, count });
				}
			} catch (e) {
				refused++;
				m.next = Date.now() + AFTER_REFUSAL;
				console.log(`${store.key}: REFUSED (${e.message.slice(0, 80)})`);
				return;
			}
			const before = Object.values(m.counts ?? {}).join("+");
			const scan = judge(m, answers, Date.now());
			m.next = Date.now() + questions.length * PACE - 60_000; // a run may start a little early
			console.log(`${store.key}: ${before || "first look"} -> ${answers.map((a) => a.count).join("+")}, ${questions.length} requests`);
			if (scan) console.log(`hot count ${JSON.stringify({ at: new Date().toISOString(), store: store.key, name: `${before} -> ${answers.map((a) => a.count).join("+")} spirits listed`, url: `${questions[0]}#${Date.now()}` })}`);
		}),
	);
	fs.writeFileSync(values.memory, JSON.stringify(memory));
	console.log(`${asked} requests, ${refused} shops refused`);
}

if (process.argv[1] === import.meta.filename) await main();
