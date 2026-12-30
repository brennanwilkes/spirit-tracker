#!/usr/bin/env node
// Acceptance check for viz/app/search_aliases.js against a real index.json, through the live
// catalog aggregation and query matcher. Rules: docs/gm-search-aliasing.md.
//
//   node tools/check_search_aliases.mjs [--index <index.json>] [--data <data worktree>] [--list]
//
// Exits 1 on any failed assertion. --list prints, for review, every group an alias returns that no listing NAME explains
// (found through a url).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { aggregateBySku } from "../viz/app/catalog.js";
import { isHiddenListing } from "../viz/app/hidden.js";
import { normalizeStoreId } from "../viz/app/stores.js";
import { keySkuForRow, matchesAllTokens, normSearchText } from "../viz/app/sku.js";
import { findItems, searchTokens } from "../viz/app/search_text.js";

const require = createRequire(import.meta.url);
const { loadSkuMap } = require("../src/utils/sku_map.js");
const { loadHiddenSet } = require("../src/utils/sku_hidden.js");
const { BOTTLERS, fold } = require("../src/utils/stats_classify.js");

const args = process.argv.slice(2);
function argVal(flag, dflt) {
	const i = args.indexOf(flag);
	return i === -1 ? dflt : args[i + 1];
}
const dataRoot = path.resolve(argVal("--data", ".worktrees/data"));
const indexFile = path.resolve(argVal("--index", path.join(dataRoot, "viz/data/index.json")));
const listExtras = args.includes("--list");

const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
const { canonicalSku } = loadSkuMap({ dbDir: path.join(dataRoot, "data/db") });
const hidden = loadHiddenSet(path.join(dataRoot, "data"));
const groups = aggregateBySku(index.items, canonicalSku, hidden);

const namesBySku = new Map();
const plainBySku = new Map(); // names and urls, without any alias
for (const r of index.items) {
	if (isHiddenListing(hidden, normalizeStoreId(r.storeLabel || r.store || ""), keySkuForRow(r))) continue;
	const sku = canonicalSku(keySkuForRow(r));
	plainBySku.set(sku, `${plainBySku.get(sku) ?? ""} ${normSearchText(`${r.name} ${r.url}`)}`);
	if (!namesBySku.has(sku)) namesBySku.set(sku, new Set());
	namesBySku.get(sku).add(String(r.name || ""));
}
const names = (sku) => [...(namesBySku.get(sku) || [])];

function search(q) {
	const tokens = searchTokens(q);
	return new Set(findItems(groups, tokens).map((g) => g.sku));
}

// Independent yardstick: the doc's "explicit G&M group" (a listing name names the bottler).
const EXPLICIT = /gordon\s*(?:&|and|\/)?\s*mac\s*phail|\bg\s*(?:&|and)\s*m\b|\bgm\b|macphails/i;
const explicit = new Set(groups.filter((g) => names(g.sku).some((n) => EXPLICIT.test(n))).map((g) => g.sku));

let failures = 0;
function check(ok, msg) {
	console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
	if (!ok) failures++;
}

const SPELLINGS = ["g&m", "G & M", "gm", "g and m", "g+m", "g/m", "gordon macphail", "Gordon & MacPhail", "gordon and macphail", "GORDON/MACPHAIL"];
const gm = search(SPELLINGS[0]);
for (const q of SPELLINGS.slice(1)) {
	const s = search(q);
	const same = s.size === gm.size && [...s].every((x) => gm.has(x));
	check(same, `"${q}" returns the same ${gm.size} groups as "g&m" (got ${s.size})`);
}

const missing = [...explicit].filter((s) => !gm.has(s));
check(missing.length === 0, `all ${explicit.size} explicit G&M groups returned (missing ${missing.length})`);
for (const s of missing) console.log(`      missing ${s}: ${names(s).join(" / ")}`);

const MARKERLESS = [
	/GLEN GRANT MR\. GEORGE LEGACY 2ND ED 1957/,
	/MR\. GEORGE EDITION 3 GLEN GRANT 1959/,
	/PRIVATE COLLECTION MILTON 1949/,
	/Braes of Glenlivet 1975 31 Year Old Connoisseurs Choice/,
];
for (const re of MARKERLESS) {
	const hits = [...gm].filter((s) => names(s).some((n) => re.test(n)));
	check(hits.length > 0, `marker-less G&M bottle included: ${re.source}`);
}

const FORBIDDEN = [/gordon'?s|gordon’s|gordon`s|gordons|\bgordon london/i, /invergordon/i, /benromach/i];
for (const re of FORBIDDEN) {
	const bad = [...gm].filter((s) => {
		const ns = names(s);
		return ns.some((n) => re.test(n)) && !ns.some((n) => EXPLICIT.test(n));
	});
	check(bad.length === 0, `no un-marked ${re.source} group in the G&M set (found ${bad.length})`);
	for (const s of bad) console.log(`      ${s}: ${names(s).join(" / ")}`);
}

const gordon = search("gordon");
check([...gordon].some((s) => names(s).some((n) => /gordon'?s london dry/i.test(n))), `"gordon" alone still returns Gordon's Gin`);

const gmMacallan = search("g&m macallan");
const strays = [...gmMacallan].filter((s) => !gm.has(s));
check(gmMacallan.size > 0 && strays.length === 0, `"g&m macallan" returns ${gmMacallan.size} groups, all G&M (${strays.length} strays)`);

const extras = [...gm].filter((s) => !explicit.has(s));
console.log(`\nG&M alias set: ${gm.size} groups = ${explicit.size} explicit + ${extras.length} via range name / url`);
if (listExtras) for (const s of extras) console.log(`  + ${s}: ${names(s).join(" / ")}`);

const named = (re) => groups.filter((g) => names(g.sku).some((n) => re.test(fold(n)))).map((g) => g.sku);
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
function checkCovers(label, set, want) {
	const gone = want.filter((s) => !set.has(s));
	check(want.length > 0 && gone.length === 0, `${label} (${want.length} wanted, ${set.size} returned, missing ${gone.length})`);
	for (const s of gone.slice(0, 10)) console.log(`      missing ${s}: ${names(s).slice(0, 3).join(" / ")}`);
}
function checkAbsent(label, set, re, unless) {
	const bad = [...set].filter((s) => names(s).some((n) => re.test(n)) && !names(s).some((n) => unless?.test(n)));
	check(bad.length === 0, `${label} (found ${bad.length})`);
	for (const s of bad.slice(0, 10)) console.log(`      ${s}: ${names(s).slice(0, 3).join(" / ")}`);
}

console.log("\nEvery spelling returns one set, holding every bottle named that way");
const SAME = [
	[["hunter laing", "Hunter Laing's", "hunterlaing", "hunter laings"], /hunter laing|old malt cask|\bomc\b|hepburn|kill devil|scarabus|first editions/i],
	[["douglas laing", "Douglas Laing's", "douglas laings"], /douglas laing|old particular|\bxop\b|^provenance|big peat|timorous beastie|scallywag|rock island|epicurean|gauldrons/i],
	[["boutique-y", "boutiquey", "boutique y", "tbwc", "that boutique-y whisky company", "That Boutique-y Whisky Co."], /tbwc|boutique-? ?y\b/i],
	[["berry bros", "berrys", "berry bros & rudd", "Berry Bros. & Rudd", "berry brothers and rudd", "bbr"], /berry bro|^berrys|^bbr/i],
	[["single cask nation", "scn", "S.C.N."], /single cask nation|\bscn\b/i],
	[["smos", "S.M.O.S", "single malts of scotland", "the single malts of scotland"], /single malts of scotland|smos|s\.m\.o\.s/i],
	[["omc", "old malt cask"], /\bomc\b|old malt cask/i],
	[["xop", "xtra old particular"], /\bxop\b|xtra old particular/i],
	[["glen garioch", "glengarioch"], /glen ?garioch/i],
	[["ad rattray", "a.d. rattray", "a d rattray"], /a\.? ?d\.? rattray/i],
	[["cadenhead", "cadenheads", "cadenhead's"], /cadenhead/i],
	[["signatory", "signatory vintage"], /signatory/i],
	[["vsop", "v.s.o.p."], /\bvsop\b/i],
];
const urlOnly = [];
for (const [spellings, re] of SAME) {
	const set = search(spellings[0]);
	const off = spellings.filter((q) => !sameSet(search(q), set));
	check(off.length === 0, `${spellings.join(" = ")}${off.length ? `; DIFFERENT: ${off.map((q) => `${q} ${search(q).size}`).join(", ")}` : ""}`);
	checkCovers(`"${spellings[0]}" finds them all`, set, named(re));
	for (const s of set) if (!names(s).some((n) => re.test(fold(n)))) urlOnly.push([spellings[0], s]);
}

console.log("\nA distillery or owner finds its other labels, and never the other way round");
const FAMILY = [
	["highland park", ["orkney"]],
	["tobermory", ["ledaig"]],
	["springbank", ["longrow", "hazelburn", "kilkerran"]],
	["loch lomond", ["inchmoan", "inchmurrin", "croftengea", "inchfad", "old rhosdhu"]],
	["knockdhu", ["ancnoc", "an cnoc"]],
	["balvenie", ["burnside"]],
	["laphroaig", ["williamson"]],
	["bruichladdich", ["port charlotte", "octomore"]],
	["macduff", ["deveron"]],
	["edradour", ["ballechin"]],
	["ardmore", ["ardlair"]],
	["glenallachie", ["meikle toir"]],
	["glenmorangie", ["westport"]],
	["glenfarclas", ["glenlitigious"]],
	["bunnahabhain", ["staoisha"]],
	["glenturret", ["ruadh mhor", "ruadh maor"]],
	["elixir distillers", ["smos", "port askaig", "black tot", "elements of islay"]],
];
for (const [parent, children] of FAMILY) {
	const set = search(parent);
	for (const child of children) {
		const re = new RegExp(`\\b${child}`, "i");
		checkCovers(`"${parent}" finds ${child}`, set, named(re));
		const own = new RegExp(child === "smos" ? "smos|s m o s|single malts of scotland" : `\\b${child.replace(/^an ?c/, "an ?c")}`);
		const stray = [...search(child)].filter((s) => !own.test(plainBySku.get(s)));
		check(stray.length === 0, `"${child}" finds only bottles that name it (${search(child).size}, ${stray.length} strays)`);
	}
}

console.log("\nNot tagged");
const hl = search("hunter laing");
const dl = search("douglas laing");
checkAbsent(`"hunter laing" has no other maker's First Edition`, hl, /kilchoman|mackmyra|vault/i, /hunter/i);
checkAbsent(`"hunter laing" has no "17 Year Old and Rare"`, hl, /year old and rare/i, /hunter/i);
checkAbsent(`"hunter laing" has no Tullibardine Sovereign`, hl, /tullibardine.*sovereign/i, /hunter/i);
checkAbsent(`"douglas laing" has no Micro-Provenance`, dl, /micro-?\s?provenance/i);
checkAbsent(`"berry bros" has no berry gin or Beachbum Berry`, search("berry bros"), /beachbum|berry gin/i);
checkAbsent(`"gordons" (the gin) has no Gordon & MacPhail`, new Set([...search("gordons")].filter((s) => gm.has(s) && !names(s).some((n) => /gordons/i.test(n)))), /./);
for (const [parent] of FAMILY) {
	checkAbsent(`"${parent}" has no Secret Speyside`, search(parent), /secret speyside/i, new RegExp(parent.split(" ")[0], "i"));
}

console.log("\nStore names find a store's bottles and never pad a bottle search");
checkAbsent(`"highland park 12" has only Highland Park and Orkney`, search("highland park 12"), /./, /highland park|orkney/i);
checkAbsent(`"crown royal" has only Crown Royal`, search("crown royal"), /./, /crown royal/i);
const atWillow = groups.filter((g) => g.searchStores.includes("willow park"));
checkCovers(`"willow park" finds everything at Willow Park`, search("willow park"), atWillow.map((g) => g.sku));
check(search("kensington springbank").size > 0, `"kensington springbank" finds bottles by the start of a store's name`);

console.log("\nThe stats page's bottlers (src/utils/stats_classify.js) agree with search");
const SHARED = { "Hunter Laing": "hunter laing", "Douglas Laing": "douglas laing", "Boutique-y": "boutique-y", "Berry Bros": "berry bros", "Single Cask Nation": "scn", "Gordon & MacPhail": "g&m" };
for (const [bottler, query] of Object.entries(SHARED)) {
	const re = BOTTLERS.find(([name]) => name === bottler)[1];
	checkCovers(`"${query}" finds every bottle #/stats counts as ${bottler}`, search(query), named(re));
}

if (listExtras) {
	console.log("\nReturned without a listing name that explains it:");
	for (const [q, s] of urlOnly) console.log(`  ${q}  ${s}: ${names(s).slice(0, 3).join(" / ")}`);
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
