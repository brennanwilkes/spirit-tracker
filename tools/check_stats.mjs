#!/usr/bin/env node
/** Hand-run tests for the #/stats rules (docs/stats-rework-plan.md §4). `node tools/check_stats.mjs` */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { healBlips, firstDays, parseEvents, rescaleUnlistedBasisChanges, RESTATE, STEP } from "./lib/stats_history.mjs";
import { prepare, priceLine, findSales, outages, arrivals, shelfCurve, lastingMoves } from "./build_viz_stats.mjs";
import { foldYears, slot, ms } from "../viz/app/stats_page/year.js";
import { STORES, storeById } from "../viz/app/stores.js";

const require = createRequire(import.meta.url);
const { BRANDS, SCOTCH_BRANDS } = require("../src/utils/brands");
const { classify, bottlerOf } = require("../src/utils/stats_classify");

const DAYS = 300;
const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.UTC(2026, 0, 20 + i)).toISOString().slice(0, 10));
const points = Array.from({ length: 31 }, (_, i) => 80 + i * 7).filter((i) => i < DAYS);
const A = Array.from({ length: 6 }, (_, i) => `old${i}`);

/** price(store, bottle, day) for every pair; 0 = not in stock */
function world(stores, bottles, price) {
	const items = Array.from({ length: bottles }, (_, b) => {
		const raw = new Map(stores.map((s) => [s, Float32Array.from({ length: DAYS }, (_, d) => price(s, b, d))]));
		const st = new Map([...raw].map(([s, a]) => [s, Float32Array.from(a)]));
		for (const a of st.values()) healBlips(a);
		return { key: `b${b}`, kind: "whisky", names: [`b${b}`], st, raw };
	});
	prepare(items, DAYS, () => "bc");
	return items;
}
const end = (items) => priceLine(items, points, firstDays(items)).at(-1);
const salesOf = (items, stores) => findSales(items, { days: DAYS, dates, firstDay: firstDays(items), live: stores });

const tests = {
	"flat prices give a flat line"() {
		assert.equal(end(world(A, 40, (s, b) => 50 + b)), 0);
	},
	"a real 10% rise everywhere reads +10%"() {
		assert.ok(Math.abs(end(world(A, 40, (s, b, d) => (50 + b) * (d >= 150 ? 1.1 : 1))) - 10) < 0.1);
	},
	"pricey new stores move nothing"() {
		assert.equal(end(world([...A, "new1", "new2"], 40, (s, b, d) => (s.startsWith("new") ? (d < 150 ? 0 : 2 * (50 + b)) : 50 + b))), 0);
	},
	"cheap bottles selling out move nothing"() {
		assert.equal(end(world(A, 40, (s, b, d) => (b < 20 && d > 150 ? 0 : 50 + 10 * b))), 0);
	},
	"a store first seen mid-sale moves nothing"() {
		assert.equal(end(world([...A, "new"], 40, (s, b, d) => (s === "new" ? (d < 140 ? 0 : (50 + b) * (d < 170 ? 0.8 : 1)) : 50 + b))), 0);
	},
	"a two-week sale moves nothing"() {
		assert.equal(end(world(A, 40, (s, b, d) => (50 + b) * (d >= 150 && d < 164 ? 0.85 : 1))), 0);
	},
	"one big store cutting 10% weighs 20 bottles, not 1,000"() {
		const m = world([...A, "big"], 400, (s, b, d) => (s === "big" ? (50 + (b % 90)) * (d >= 150 ? 0.9 : 1) : b < 20 ? 50 + b : 0));
		assert.ok(Math.abs(end(m) - 100 * (0.9 ** (1 / 7) - 1)) < 0.1, `got ${end(m)}`);
	},
	"a move is back-dated to the day it began"() {
		const a = lastingMoves(Float32Array.from({ length: 100 }, (_, d) => (d < 30 ? 50 : 60)));
		assert.deepEqual([a[29], a[30], a[99]], [50, 60, 60]);
	},

	"today's tax change: every earlier price is restated, so nothing steps"() {
		for (const store of ["maltsandgrains", "whiskydrop", "mixtale", "devine"]) {
			const e = parseEvents([{ ts: "2026-08-01T00:00:00Z", p: "$104.99" }, { ts: "2026-12-23T01:51:45Z", p: "$99.99" }], store);
			assert.deepEqual(e.map((x) => x[1]), [99.99, 99.99], store);
		}
	},
	"a bottle that was sold out over the tax change is restated too"() {
		const e = parseEvents([{ ts: "2026-08-01T00:00:00Z", p: "$104.99" }, { ts: "2026-09-01T00:00:00Z" }, { ts: "2027-02-01T00:00:00Z", p: "$99.99" }], "whiskydrop");
		assert.deepEqual(e.map((x) => x[1]), [99.99, 0, 99.99]);
	},
	"Silver Springs: both halves of its old mixed feed land on one basis"() {
		const run = (before) => parseEvents([{ ts: "2026-09-04T17:00:00Z", p: before }, { ts: "2026-12-20T01:34:25Z", p: "$109.95" }, { ts: "2026-12-23T07:40:00Z", p: "$104.71" }], "silversprings").map((x) => x[1]);
		for (const before of ["$104.62", "$109.85"]) for (const p of run(before)) assert.ok(Math.abs(p / 104.71 - 1) < 0.002, `${before} -> ${p}`);
	},
	"Strath's Whisky Folk price: only bottles that have one are restated"() {
		const run = (p) => parseEvents([{ ts: "2026-02-01T00:00:00Z", p: "$100.00" }, { ts: "2026-02-23T20:18:00Z", p }], "strath").map((x) => x[1]);
		assert.deepEqual(run("$95.00"), [95, 95]);
		assert.deepEqual(run("$90.00"), [90, 90]);
		assert.deepEqual(run("$80.00"), [100, 80]);
		assert.deepEqual(parseEvents([{ ts: "2026-02-01T00:00:00Z", p: "$100.00" }, { ts: "2026-05-01T00:00:00Z", p: "$95.00" }], "strath").map((x) => x[1]), [100, 95]);
	},
	"other stores are never restated"() {
		assert.equal(parseEvents([{ ts: "2026-08-01T00:00:00Z", p: "$104.99" }], "kwm")[0][1], 104.99);
	},
	"every store in the basis table exists"() {
		for (const c of [...RESTATE, ...STEP]) assert.notEqual(storeById(c.store), null, c.store);
	},
	"an unlisted basis change is caught, with a warning"() {
		const m = world(A, 80, (s, b, d) => (50 + b) * (s === "old0" && d >= 150 ? 1 / 1.05 : 1));
		const said = [];
		rescaleUnlistedBasisChanges(m, (x) => said.push(x));
		prepare(m, DAYS, () => "bc");
		assert.equal(said.length, 1);
		assert.ok(Math.abs(end(m)) < 0.05);
		assert.equal(salesOf(m, A).pending.length, 0);
	},
	"neither end of a storewide sale is mistaken for a basis change"() {
		const m = world(A, 80, (s, b, d) => (50 + b) * (s === "old0" && d >= 150 && d < 155 ? 0.9 : 1));
		rescaleUnlistedBasisChanges(m, assert.fail);
	},

	"a storewide sale is found, with dates, depth and size"() {
		const m = world(A, 80, (s, b, d) => (50 + b) * (s === "old0" && d >= 150 && d < 155 ? 0.9 : 1));
		assert.deepEqual(salesOf(m, A).sales, [["old0", dates[150], dates[154], 100, 10, 80]]);
	},
	"a one-day sale is found"() {
		const m = world(A, 80, (s, b, d) => (50 + b) * (s === "old0" && d === 150 ? 0.88 : 1));
		assert.equal(salesOf(m, A).sales.length, 1);
	},
	"a permanent cut is not a sale"() {
		const r = salesOf(world(A, 80, (s, b, d) => (50 + b) * (s === "old0" && d >= 150 ? 0.9 : 1)), A);
		assert.deepEqual([r.sales.length, r.pending.length], [0, 0]);
	},
	"a running sale waits in pending"() {
		const r = salesOf(world(A, 80, (s, b, d) => (50 + b) * (s === "old0" && d >= DAYS - 5 ? 0.9 : 1)), A);
		assert.deepEqual([r.sales.length, r.pending], [0, [["old0", dates[DAYS - 5]]]]);
	},

	"an outage is neither a sell-out nor a wave of arrivals"() {
		const m = world(["old0"], 80, (s, b, d) => (d >= 100 && d < 110 ? 0 : b < 40 && d < 60 ? 0 : 50 + b));
		const first = firstDays(m);
		const v = arrivals(m, DAYS, first, outages(m, DAYS, first));
		assert.ok(v.every((x) => !x.gone && x.start !== 110));
	},
	"a real sell-out counts, and bottles still there are not survivors"() {
		assert.equal(shelfCurve([{ days: 10, gone: true }, { days: 40, gone: false }], 30)[2], 50);
		assert.equal(shelfCurve([{ days: 10, gone: true }, { days: 5, gone: false }], 30)[2], 0);
	},

	"calendar: a sale fills its own weeks only"() {
		const y = foldYears([{ from: "2026-05-04", to: "2026-05-10", strength: 1 }], [], "2026-01-01", "2026-12-31");
		assert.equal(y.filter((v) => v > 0).length, 2);
	},
	"calendar: two years on the same week stay at full strength"() {
		const y = foldYears([{ from: "2026-05-15", to: "2026-05-16", strength: 1 }, { from: "2027-05-15", to: "2027-05-16", strength: 1 }], [], "2026-01-01", "2027-12-31");
		assert.equal(y[slot(ms("2026-05-15"))], 1);
	},
	"calendar: a week apart is half strength in both"() {
		const y = foldYears([{ from: "2026-05-15", to: "2026-05-15", strength: 1 }, { from: "2027-05-22", to: "2027-05-22", strength: 1 }], [], "2026-01-01", "2027-12-31");
		assert.deepEqual([y[slot(ms("2026-05-15"))], y[slot(ms("2027-05-22"))]], [0.5, 0.5]);
	},
	"calendar: a new January does not fade last year"() {
		const y = foldYears([{ from: "2026-05-15", to: "2026-05-15", strength: 1 }], [], "2026-01-01", "2027-01-20");
		assert.equal(y[slot(ms("2026-05-15"))], 1);
	},
	"calendar: weeks before tracking, or part watched, are unknown"() {
		const y = foldYears([], [], "2026-06-06", "2026-12-31");
		assert.equal(y[slot(ms("2026-03-01"))], null);
		assert.equal(y[slot(ms("2026-06-06"))], null);
		assert.equal(y[slot(ms("2026-07-01"))], 0);
	},
	"calendar: an unsettled cut is unknown, not 'no sale'"() {
		assert.equal(foldYears([], ["2026-11-22"], "2026-01-01", "2026-12-31")[slot(ms("2026-12-10"))], null);
	},
	"calendar: a sale over New Year lands at both ends"() {
		const y = foldYears([{ from: "2026-12-28", to: "2027-01-03", strength: 1 }], [], "2026-01-01", "2027-02-28");
		assert.ok(y[51] > 0 && y[0] > 0);
	},
	"calendar: leap day keeps later dates in their slot"() {
		assert.equal(slot(ms("2028-10-15")), slot(ms("2027-10-15")));
	},

	"brand table: no duplicate names or fragments"() {
		const names = BRANDS.map((b) => b[0]);
		const parts = BRANDS.flatMap((b) => b[1]);
		assert.deepEqual(names.filter((x, i) => names.indexOf(x) !== i), []);
		assert.deepEqual(parts.filter((x, i) => parts.indexOf(x) !== i), []);
		assert.deepEqual([...SCOTCH_BRANDS].filter((x) => !names.includes(x)), []);
	},
	"indie bottlers: ranges, house brands and abbreviations count, look-alikes do not"() {
		const cases = {
			"Douglas Laing": ["XOP Port Ellen 40Yo", "PROVENANCE TALISKER 6 YO", "Scallywag Mini 50ml", "DL MORTLACH 7 YR", "The Epicurean - 12 Years Old"],
			"Hunter Laing": ["OMC GLENTAUCHERS 18", "Hepburn's Choice Talisker 2011", "First Edition Ben Nevis", "OLD & RARE LAPHROAIG 18 YO", "Scarabus 10 Year Old"],
			"Elixir Distillers": ["S.M.O.S Imperial 26 Years Old", "SMOS Linkwood 13 Year", "Port Askaig 28 Year", "Elements of Islay Cl14"],
			"Berry Bros": ["Berrys Glenlossie 2013", "Bbr Glen Moray 18yo"],
			"Boutique-y": ["Tbwc Few Batch 5 6Yo", "Boutique-y Macduff 10 Year"],
			"Single Cask Nation": ["Scn Williamson 10 Year", "S.C.N. GLEN GARIOCH"],
			"The Whisky Agency": ["The Whisky Agency Glen Grant 1998", "TWA Braeval 7 YO"],
		};
		for (const [bottler, names] of Object.entries(cases)) {
			for (const n of names) assert.deepEqual([bottlerOf([n]), classify([n], "whisky").indie], [bottler, true], n);
		}
		const official = ["Bruichladdich Micro-Provenance Cask 1188", "Kilchoman Family Collection First Edition 11 Year Old", "Tullibardine Sovereign", "GLENROTHES - 17 YEAR OLD AND RARE", "Aberlour Octave"];
		for (const n of official) assert.deepEqual([bottlerOf([n]), classify([n], "whisky").indie], [null, false], n);
	},
	"store regions are bc or ab"() {
		assert.deepEqual([...new Set(STORES.map((s) => s.region))].sort(), ["ab", "bc"]);
	},
};

let failed = 0;
for (const [name, run] of Object.entries(tests)) {
	try {
		run();
		console.log(`ok    ${name}`);
	} catch (e) {
		failed++;
		console.log(`FAIL  ${name}\n      ${String(e.message).split("\n").slice(0, 12).join("\n      ")}`);
	}
}
console.log(`${Object.keys(tests).length - failed} of ${Object.keys(tests).length} passed`);
process.exit(failed === 0 ? 0 : 1);
