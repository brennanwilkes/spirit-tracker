#!/usr/bin/env node
/** Hand-run tests for the #/stats rules (docs/stats-rework-plan.md §4). `node tools/check_stats.mjs` */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { healBlips, firstDays, parseEvents, frozenDays, rescaleUnlistedBasisChanges, RESTATE, STEP } from "./lib/stats_history.mjs";
import { prepare, priceLine, findSales, outages, arrivals, shelfCurve, lastingMoves, sellOut, tabOf, brandSearch, corePrice, coreRange } from "./build_viz_stats.mjs";
import { productLabel } from "./lib/product_label.mjs";
import { productSeries } from "./lib/product_series.mjs";
import { matchesAllTokens } from "../viz/app/sku.js";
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
		return { key: `b${b}`, kind: "whisky", names: [`b${b}`], st, raw, brief: new Map() };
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
		const v = arrivals(m, DAYS, first, outages(m, DAYS, first), {});
		assert.ok(v.every((x) => !x.gone && x.start !== 110));
	},
	"a real sell-out counts, and bottles still there are not survivors"() {
		assert.equal(shelfCurve([{ days: 10, gone: true }, { days: 40, gone: false }], 30)[2], 50);
		const sold = [{ days: 10, gone: true }, { days: 20, gone: true }];
		assert.deepEqual([shelfCurve([...sold, { days: 5, gone: false }], 30)[4], shelfCurve(sold, 30)[4]], [50, 0]);
	},
	"stock that was there before the watch began is followed too"() {
		const m = world(["old0"], 80, (s, b, d) => (b === 0 && d >= 100 ? 0 : 50 + b));
		const first = firstDays(m);
		const v = arrivals(m, DAYS, first, outages(m, DAYS, first), {});
		assert.deepEqual([v.length, v.filter((x) => x.gone).map((x) => x.start + x.days)], [80, [100]]);
	},

	"sell-outs: Scotch takes series that keep selling out, not staples, one-offs or a single bottle"() {
		// 0-2 are one series, each edition gone ten days after it comes; 3 sells out as often but is one bottle; 4 is a staple with one gap
		const cycle = (b, d) => (d >= 60 && (d + 20 * b) % 60 < 10 ? 80 : 0);
		const m = world(A, 30, (s, b, d) => (b < 4 ? cycle(b, d) : b === 4 ? (d >= 200 && d < 210 ? 0 : 80) : 80));
		const names = ["Laphroaig Zorblax 2025", "Laphroaig Zorblax 2026", "Laphroaig Zorblax 2027", "Glenmorangie Harrison Ford", "Glenlivet 12"];
		const brands = ["Laphroaig", "Laphroaig", "Laphroaig", "Glenmorangie", "Glenlivet"];
		for (const [i, it] of m.entries()) Object.assign(it, { names: [names[i] ?? `Glen Grant Cask ${100 + i}`], brand: brands[i] ?? "Glen Grant", age: null, american: false, indie: false, odd: false });
		const first = firstDays(m.slice(5));
		const rows = sellOut(m, { days: DAYS, firstDay: first, frozen: {}, down: outages(m, DAYS, first) }).Scotch.map((r) => r.label);
		assert.deepEqual(rows, ["Laphroaig Zorblax", "Market average"]);
	},
	"sell-outs: in Campbeltown one regular bottle is enough, and a new one appears by itself"() {
		const m = world(A, 30, (s, b, d) => (b === 0 ? (d >= 60 && d % 60 < 10 ? 150 : 0) : 80));
		for (const [i, it] of m.entries()) Object.assign(it, { names: [i === 0 ? "Witchburn 12 Year Old Campbeltown Single Malt" : `Glen Grant ${i}`], brand: i === 0 ? null : "Glen Grant", age: null, american: false, indie: false, odd: false });
		const first = firstDays(m.slice(1));
		assert.match(sellOut(m, { days: DAYS, firstDay: first, frozen: {}, down: outages(m, DAYS, first) }).Campbeltown[0].label, /Witchburn/);
	},
	"sell-outs: tabs go by who made it, and a small bourbon maker has none"() {
		const tab = (name, brand, american) => tabOf({ items: [{ names: [name], brand, american }] });
		assert.deepEqual(
			[tab("Glen Scotia 15", "Glen Scotia", false), tab("Octomore 16.1", "Octomore", false), tab("Kavalan Solist", "Kavalan", false), tab("Stagg Jr", "Stagg", true), tab("Booker's 2026-01", "Booker's", true), tab("Blood Oath Pact 12", "Blood Oath", true)],
			["Campbeltown", "Scotch", "World", "Allocated bourbon", "Classic bourbon", null],
		);
	},
	"sell-outs: a bottle flicking in and out of stock is one stay, not a run of sell-outs"() {
		// BSW and Lagavulin Offerman, spring 2026: five spells of a few days, never more than six days apart
		const m = world(A, 30, (s, b, d) => (b > 0 ? 80 : [[100, 101], [107, 109], [111, 112], [116, 118], [124, 130]].some(([x, y]) => d >= x && d <= y) ? 125 : 0));
		const first = firstDays(m.slice(1));
		const stays = arrivals([m[0]], DAYS, first, outages(m, DAYS, first), {}).filter((x) => x.store === [...m[0].st.keys()][0]);
		assert.deepEqual(stays.map((x) => [x.start, x.days, x.gone]), [[100, 31, true]]);
	},
	"sell-outs: a bottle gone the day it came is an arrival that sold out"() {
		const m = world(A, 30, (s, b) => (b === 0 ? 0 : 80));
		m[0].brief.set(A[0], new Set([150]));
		const first = firstDays(m.slice(1));
		assert.deepEqual(arrivals([m[0]], DAYS, first, outages(m, DAYS, first), {}), [{ store: A[0], start: 150, days: 1, gone: true, age: 1 }]);
	},
	"sell-outs: editions are one product, different bottles are not"() {
		const list = [
			...[["Laphroaig Cairdeas 2025", "Laphroaig"], ["Laphroaig Cairdeas 2026", "Laphroaig"]],
			...[["E.H. Taylor Small Batch", "E.H. Taylor"], ["E.H. Taylor Barrel Proof", "E.H. Taylor"]],
			...[["Blanton's Gold", "Blanton's"], ["Blanton's Original", "Blanton's"]],
			...[["Old Forester 1910", "Old Forester"], ["Old Forester 1920", "Old Forester"]],
			...[["Kilkerran Heavily Peated Batch 13", "Kilkerran"], ["Kilkerran Heavily Peated Batch 14", "Kilkerran"]],
			...[["Jack Daniels BP Rye", "Jack Daniel's"], ["Jack Daniel's Barrel Proof Rye", "Jack Daniel's"]],
			...[["Ichiro's Malt & Grain World", "Chichibu"], ["Ichiro's Chichibu Single Cask 5658", "Chichibu"], ["Ichiro's Chichibu Single Cask 16044", "Chichibu"]],
		];
		const p = productSeries(list.map(([name, brand], i) => ({ key: `k${i}`, names: [name], brand, age: null })));
		assert.deepEqual(p.map((x) => x.items.length), [2, 1, 1, 1, 1, 1, 1, 2, 2, 1, 2]);
		assert.equal(p.find((x) => /BP Rye/.test(x.items[0].names[0])).editions, 1); // the same bottle listed twice is not two editions
	},
	"a rum cask finish is still Scotch, a rum is not"() {
		assert.ok(classify(["Glenfiddich 21 Year Old Gran Reserva Rum Cask Finish"], "whisky").scotch);
		assert.ok(!classify(["Caribbean Rum 12 Year"], "whisky").scotch);
	},
	"product labels are short and readable"() {
		assert.equal(productLabel(["EH TAYLOR SMALL BATCH", "E.H. Taylor Small Batch Bourbon 750ml", "E.H. Taylor, Jr. Small Batch"]), "E.H. Taylor Small Batch");
		assert.equal(productLabel(["SPRINGBANK 10YO 700ML", "Springbank 10 Year Old Single Malt Scotch Whisky"]), "Springbank 10");
	},
	"a brand tile searches for what its bottles share"() {
		const it = (age, ...names) => ({ age, names });
		assert.equal(brandSearch("Glenfiddich", [it(12, "Glenfiddich 12 Year Old")], true), "Glenfiddich 12");
		assert.equal(brandSearch("Glenfiddich", [it(15, "Glenfiddich 15yo"), it(16, "Glenfiddich 16yo")], true), "Glenfiddich");
		assert.equal(brandSearch("Aberlour", [it(null, "Aberlour A'bunadh")], false), "Aberlour bunadh");
		assert.equal(brandSearch("Aberlour", [it(null, "Aberlour A'bunadh"), it(null, "Aberlour Casg Annamh")], false), "Aberlour");
	},
	"search: an age is a whole number"() {
		assert.ok(matchesAllTokens("glenfiddich 12yo 112400", ["12"]));
		assert.ok(!matchesAllTokens("glenfiddich 15 112400", ["12"]));
	},

	"calendar: a sale fills its own weeks only"() {
		const y = foldYears([{ from: "2026-05-04", to: "2026-05-10", strength: 1 }], [], "2026-01-01", "2026-12-31");
		assert.equal(y.filter((v) => v > 0).length, 2);
	},
	"a brand tile's price is its core range: no special release, no indie bottling beside official ones"() {
		const it = (stores, mid, indie = false) => ({ live: Array.from({ length: stores }, (_, i) => [`s${i}`, mid]), mid, indie });
		assert.equal(corePrice([it(72, 81), it(1, 470)]), 81);
		assert.equal(corePrice([it(10, 80), it(10, 300, true)]), 80);
		assert.equal(corePrice([it(2, 100, true)]), 100);
		assert.equal(corePrice([it(58, 71), it(13, 712)]), 71);
	},
	"a shelf nobody could read is not stock that failed to sell"() {
		// unreadable from day 118 to 170: 0 was gone when the store came back, 1 was still there and sold later
		const m = world(A, 40, (s, b, d) => (b > 1 ? 80 : s === "old0" && d >= 100 && d < (b === 0 ? 171 : 180) ? 150 : 0));
		const first = firstDays(m.slice(2));
		const frozen = { old0: new Set(Array.from({ length: 53 }, (_, i) => 118 + i)) };
		const stays = (f) => arrivals(m.slice(0, 2), DAYS, first, outages(m, DAYS, first), f).map((x) => [x.start, x.days, x.gone]);
		assert.deepEqual(stays(frozen), [[100, 18, true], [100, 80, true]]);
		const blocked = { old0: new Set(Array.from({ length: DAYS - 118 }, (_, i) => 118 + i)) };
		assert.deepEqual(stays(blocked), [[100, 18, false], [100, 18, false]]);
		assert.deepEqual([...frozenDays({ x: [["2026-01-22", "2026-01-25"]] }, (d) => Number(d.slice(-2))).x], [23, 24]);
	},
	"special editions stay out of the regular range"() {
		const special = (...names) => classify(names, "whisky").special;
		assert.ok(special("Highland Park Fire Edition 15", "Glenfiddich 16 Aston Martin"));
		assert.ok(!special("Lagavulin Distillers Edition 2022") && !special("Planteray XO 20th Anniversary") && !special("Planteray PXXO (20th) Anniversary"));
		assert.ok(!classify(["Barr An Uisce 10 Year Old Single Malt"], "whisky").scotch && !classify(["White Heather 15 yo"], "whisky").scotch);
		const range = coreRange([{ n: 60 }, { n: 5 }, { n: 20 }, { n: 40, special: true }], (it) => it.n);
		assert.deepEqual(range.map((it) => it.n), [60, 20]);
	},
	"an odd size counts as one even when most stores leave the size out"() {
		const odd = (...names) => classify(names, "whisky").odd;
		assert.ok(odd("Aberfeldy 16", "Aberfeldy 16 Madeira", "Aberfeldy 16 yo", "Aberfeldy 16 Year Old Madeira Cask 1L"));
		assert.ok(odd("Highland Park 12", "Highland Park 12yo", "Highland Park 12 yr", "Highland Park 12 375ml"));
		assert.ok(!odd("Knob Creek 12", "Knob Creek 12 750ml", "Knob Creek 12 700 mL", "Knob Creek 12 375ml"));
		assert.ok(!odd("Highland Park 12", "Highland Park 12 750ML 43%"));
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
