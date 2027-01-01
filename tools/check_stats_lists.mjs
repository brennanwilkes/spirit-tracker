#!/usr/bin/env node
/**
 * Hand-run check of the curated #/stats lists (src/utils/stats_index.js, src/utils/brands.js). Run from the data worktree:
 *
 *   node tools/check_stats_lists.mjs            what is missing, stale or ambiguous
 *   node tools/check_stats_lists.mjs --since YYYY-MM-DD    also: which bottles first seen since then the name rules may have misread
 *   node tools/check_stats_lists.mjs --draft    a full fresh draft of `BOTTLES`, to read and merge by hand
 *
 * The name patterns below only DRAFT the lists; the page uses the SKUs. A pattern is [name, must match, must not match] and
 * half of a bottle's store names have to agree.
 */
import path from "node:path";
import { createRequire } from "node:module";
import { loadHistory } from "./lib/stats_history.mjs";

const require = createRequire(import.meta.url);
const { INDEXES, NOT_IN_INDEX } = require("../src/utils/stats_index");
const { BRANDS, SCOTCH_BRANDS } = require("../src/utils/brands");

const PATTERNS = {
	gin: [
		["Tanqueray", /tanqueray/i, /ten\b|no\.? ?10|rangpur|sevilla|royale|malacca|0\.0/i],
		["Tanqueray No. Ten", /tanqueray.*(ten\b|no\.? ?10)/i],
		["Bombay Sapphire", /bombay/i, /east|sunset|bramble|citron|premier|murcian/i],
		["Beefeater", /beefeater/i, /\b24\b|pink|orange|crown/i],
		["Gordon's", /gordon/i, /pink|macphail|orange|lemon|sloe/i],
		["Hendrick's", /hendrick/i, /oasium|neptunia|orbium|another|flora|lunar|cabaret|absinthe|grand/i],
		["Empress 1908", /empress/i, /rose|cucumber|cocktail|oak|elder/i],
		["Sheringham Seaside", /sheringham.*seaside/i],
		["The Botanist", /botanist/i, /cask|rested|aged|hebridean/i],
		["Aviation", /aviation/i],
		["Roku", /\broku\b/i, /sakura|sencha/i],
		["Drumshanbo Gunpowder", /drumshanbo/i, /orange|citrus|brazil|pineapple/i],
		["Citadelle", /citadelle/i, /jardin|yuzu|rouge|old tom|reserve/i],
		["Isle of Harris", /harris/i],
		["Glendalough Wild", /glendalough/i, /rose/i],
		["Nikka Coffey", /nikka.*coffey/i],
		["Gin Mare", /gin mare/i, /capri/i],
		["Sipsmith", /sipsmith/i, /lemon|sloe|v\.?j|strawberr/i],
		["Dillon's Dry 7", /dillon.*\b7\b/i],
		["Boodles", /boodles/i, /rhub|mulb/i],
		["Plymouth", /plymouth/i, /sloe|navy/i],
		["Hayman's", /hayman.*london dry/i],
		["Fords", /\bfords\b/i, /officer|sloe/i],
		["No. 3", /no\.? 3 london/i],
		["Ungava", /ungava/i],
		["Monkey 47", /monkey 47/i, /sloe|distiller/i],
		["Malfy Originale", /malfy.*original/i],
		["Bulldog", /bulldog/i],
		["Martin Miller's", /martin miller/i],
		["Brockmans", /brockman/i],
		["Caorunn", /caorunn/i, /rasp|highland/i],
		["Edinburgh", /edinburgh gin/i, /rhub|rasp|cannon|seaside|elder|orange/i],
		["Four Pillars", /four pillars.*rare/i],
		["Ki No Bi", /ki no bi/i, /sei|tea/i],
		["Silent Pool", /silent pool/i],
		["Opihr", /opihr/i],
		["Whitley Neill", /whitley.*(original|london dry)/i],
		["Broker's", /broker'?s/i],
		["Eau Claire Parlour", /eau claire.*parlour/i],
		["Wallflower", /wallflower/i],
		["Tanqueray Rangpur", /tanqueray.*rangpur/i],
		["Citadelle Jardin", /citadelle.*jardin/i],
	],
	rum: [
		["Appleton Signature", /appleton.*signature/i],
		["Appleton 8", /appleton.*\b8\b/i],
		["Appleton 12", /appleton.*(\b12(?!\d)|rare cask)/i],
		["Appleton 15", /appleton.*\b15\b/i],
		["El Dorado 8", /el dorado.*\b8\b/i],
		["El Dorado 12", /el dorado.*\b12\b/i],
		["El Dorado 15", /el dorado.*\b15\b/i],
		["El Dorado 21", /el dorado.*\b21\b/i],
		["Flor de Caña 7", /flor de cana.*\b7\b/i],
		["Flor de Caña 12", /flor de cana.*\b12\b/i],
		["Flor de Caña 18", /flor de cana.*\b18\b/i],
		["Havana Club 7", /havana.*\b7/i],
		["Mount Gay Eclipse", /mount gay.*eclipse/i],
		["Mount Gay Black Barrel", /mount gay.*black barrel/i],
		["Mount Gay XO", /mount gay.*\bxo\b/i],
		["Diplomático Exclusiva", /diplomatico.*exclusiv/i],
		["Diplomático Mantuano", /mantuano/i],
		["Zacapa 23", /zacapa.*\b23\b/i],
		["Planteray 3 Stars", /(plantation|planteray).*(3|three) star/i],
		["Planteray 5", /(plantation|planteray).*\b5\b/i],
		["Planteray XO", /(plantation|planteray).*(20th|\bxo\b)/i],
		["Planteray OFTD", /o\.?f\.?t\.?d/i],
		["Smith & Cross", /smith (&|and) cross/i],
		["Black Tot", /black tot.*(finest|caribbean)|^black tot rum/i],
		["Bacardi 8", /bacardi.*\b8\b/i],
		["Matusalem 15", /matusalem.*\b15\b/i],
		["Angostura 7", /angostura.*\b7/i],
		["Appleton 21", /appleton.*\b21\b/i],
		["Bacardi 10", /bacardi.*\b10\b/i],
		["Ron Abuelo 7", /abuelo.*\b7/i],
		["Ron Abuelo 12", /abuelo.*\b12/i],
		["Barceló Imperial", /barcelo.*imperial/i],
		["Doorly's 12", /doorly.*\b12/i],
		["Doorly's XO", /doorly.*\bxo\b/i],
		["Hampden 8", /hampden.*\b8\b/i],
		["Brugal 1888", /brugal.*1888/i],
		["Don Papa", /don papa/i, /masskara|rye|sherry|port|10/i],
		["Dictador 12", /dictador.*\b12/i],
		["Santa Teresa 1796", /santa teresa.*1796/i],
		["Kirk & Sweeney 12", /kirk.*sweeney.*(12|reserva\b)/i],
		["Pusser's Blue Label", /pusser/i, /15|gunpowder|proof|spiced/i],
		["Goslings Black Seal", /gosling.*black seal/i, /151/],
		["Eminente", /eminente/i],
		["Botran 18", /botran.*(18|solera)/i],
	],
	nas: [
		["Laphroaig Quarter Cask", /laphroaig.*quarter cask/i],
		["Laphroaig Select", /laphroaig.*select/i],
		["Laphroaig Lore", /laphroaig.*\blore\b/i],
		["Bruichladdich Classic Laddie", /classic laddie/i],
		["Kilchoman Machir Bay", /machir bay/i, /cask strength/i],
		["Kilchoman Sanaig", /sanaig/i, /cask strength/i],
		["Auchentoshan Three Wood", /auchentoshan.*three wood/i],
		["Talisker Storm", /talisker.*storm/i],
		["Oban Little Bay", /oban.*little bay/i],
		["Glenlivet Founder's Reserve", /glenlivet.*founder/i],
		["Glenlivet Caribbean", /glenlivet.*caribbean/i],
		["Tamnavulin Double Cask", /tamnavulin.*double/i],
		["Tamnavulin Sherry Cask", /tamnavulin.*sherry/i],
		["Tomatin Legacy", /tomatin.*legacy/i],
		["Glenfiddich Fire & Cane", /fire (&|and) cane/i],
		["Deanston Virgin Oak", /deanston.*virgin oak/i, /cask strength/i],
		["Glen Scotia Double Cask", /glen scotia.*double cask/i],
		["Longrow Peated", /longrow.*peated/i],
		["Smokehead", /smokehead/i, /high voltage|rum|sherry|twisted|tequila|\b15\b/i],
		["Glen Garioch Founder's", /glen garioch.*founder/i],
		["Bunnahabhain Stiùireadair", /bunnahabhain.*st(i)?u/i],
		["Bunnahabhain Toiteach", /toiteach/i],
		["Bruichladdich Organic", /bruichladdich.*organic/i],
		["Laphroaig Elements", /laphroaig.*elements/i],
		["Talisker Port Ruighe", /port ruighe/i],
		["Talisker Distillers Ed.", /talisker.*distiller'?s'? edition/i],
		["Lagavulin Distillers Ed.", /lagavulin.*distiller'?s'? edition/i],
		["Dalmore Cigar Malt", /dalmore.*cigar/i],
		["Dalmore Port Wood", /dalmore.*port wood/i],
		["Jura Seven Wood", /jura.*seven wood/i],
		["Lindores 1494", /lindores.*1494/i],
		["Arran Robert Burns", /arran.*burns/i],
		["Arran Barrel Reserve", /arran.*barrel reserve/i],
		["Arran Sauternes", /arran.*sauternes/i],
		["Arran Port Cask", /arran.*port cask/i],
		["Lagg Kilmory", /lagg.*kilmory/i],
		["Lagg Corriecravie", /corriecravie/i],
		["Glenrothes Maker's Cut", /glenrothes.*maker/i],
		["Tullibardine Sovereign", /tullibardine.*sovereign/i],
		["Tullibardine 225", /tullibardine.*225/i],
		["Tullibardine 228", /tullibardine.*228/i],
		["Tullibardine 500", /tullibardine.*\b500 sherry/i],
		["GlenDronach Port Wood", /glendronach.*port wood/i],
		["Glenglassaugh Sandend", /sandend/i],
		["Glenglassaugh Portsoy", /portsoy/i],
		["Glenturret Triple Wood", /glenturret.*triple wood/i],
		["Meikle Tòir Original", /meikle toir.*original/i],
		["Smokehead Sherry Bomb", /smokehead.*sherry bomb/i],
		["Ardnamurchan AD/", /ardnamurchan ad\/?(?!.*(cask|midgie|sherry|paul|cs\b|\b10))/i],
		["Lochlea Our Barley", /lochlea.*our barley/i],
		["Ardnahoe Infinite Loch", /ardnahoe.*infinite/i],
		["Ardnahoe Bholsa", /bholsa/i],
		["Cù Bòcan Signature", /cu bocan.*signature/i],
		["Glasgow 1770 Original", /1770.*original/i],
		["Raasay Hebridean", /raasay.*hebridean/i],
		["Bladnoch Vinaya", /vinaya/i],
		["Clydeside Stobcross", /stobcross/i],
		["The Hearach", /hearach/i, /oloroso|fino|amontillado/i],
		["Tomintoul Peaty Tang", /peaty tang/i],
		["Torabhaig Allt Gleann", /allt gleann/i, /batch strength/i],
		["Torabhaig Cnoc na Mòine", /cnoc na moine/i],
		["Scapa Glansa", /glansa/i],
		["Ncnean Organic", /ncnean.*organic/i, /cask strength/i],
		["Glenmorangie X", /glenmorangie x\b/i],
		["Old Pulteney Harbour", /pulteney.*harbour/i],
		["Glencadam Origin 1825", /glencadam.*1825/i],
		["Compass Box Peat Monster", /peat monster/i, /cask strength/i],
		["Compass Box Orchard House", /orchard house/i],
		["Compass Box Nectarosity", /nectarosity/i],
		["Compass Box Crimson Casks", /crimson casks/i],
		["Compass Box Spice Tree", /spice tree/i],
	],
	cs: [
		["Aberlour A'bunadh", /bunad?h?/i, /alba|bunnahabhain/i],
		["A'bunadh Alba", /bunad.*alba/i],
		["Glenfarclas 105", /glenfarclas.*\b105\b/i],
		["Ardbeg Uigeadail", /uigeadail/i],
		["Ardbeg Corryvreckan", /corryvreckan/i],
		["Lagavulin 12 CS", /lagavulin.*\b12\b/i],
		["Bunnahabhain 12 CS", /bunnahabhain.*cask strength/i],
		["GlenAllachie 10 CS", /glenallachie.*\b10\b.*(cask strength|batch)/i],
		["GlenDronach CS", /glendronach.*cask strength/i],
		["Highland Park CS", /highland park.*cask strength/i],
		["Kilchoman Machir Bay CS", /kilchoman.*machir.*cask strength/i],
		["Kilchoman Sanaig CS", /kilchoman.*sanaig.*cask strength/i],
		["Kilchoman Batch Strength", /kilchoman.*batch strength/i],
		["Arran Machrie Moor CS", /machrie.*cask strength/i],
		["Octomore", /octomore/i],
		["Ardnamurchan CS", /ardnamurchan.*cask strength/i],
		["Tamdhu Batch Strength", /tamdhu.*batch/i],
		["Glengoyne CS", /glengoyne.*cask strength/i],
		["Benromach CS", /benromach.*cask strength/i],
		["Deanston Virgin Oak CS", /deanston.*cask strength/i],
		["Edradour 12 CS", /edradour.*\b12\b.*cask strength/i],
		["Laphroaig 10 CS", /laphroaig.*\b10\b.*(cask strength|batch)/i],
		["Springbank 12 CS", /springbank.*12.*cask strength/i],
		["Laphroaig Cairdeas", /cairdeas/i],
		["Ardbeg 10 CS", /ardbeg.*(10|ten)\b.*cask strength/i],
		["BenRiach CS", /benriach.*cask strength/i],
		["Glen Scotia Victoriana", /victoriana/i],
		["Kilkerran 8 CS", /kilkerran.*\b8\b/i],
		["Kilkerran Heavily Peated", /kilkerran.*heavily/i],
		["Longrow 100 Proof", /longrow.*100 proof/i],
		["Kingsbarns Balcomie CS", /kingsbarns.*cask strength/i],
		["Lindores Friar John Cor", /friar john/i],
		["Macallan Classic Cut", /macallan.*classic cut/i],
		["Peat's Beast Batch Strength", /peat'?s beast.*batch/i, /px|pedro/i],
		["Peat's Beast PX", /peat'?s beast.*(px|pedro)/i],
		["Smokehead High Voltage", /high voltage/i],
		["Spey Trutina", /\bspey\b.*trutina/i],
		["Spey Fumare", /\bspey\b.*fumare.*(cask|batch) strength/i],
		["Spey Tenne", /\bspey\b.*tenn?e.*(cask|batch) strength/i],
		["Ileach CS", /ileach.*cask strength/i],
		["Torabhaig Batch Strength", /torabhaig.*batch strength/i],
		["Wolfburn Langskip", /langskip/i],
		["Macallan 12 110 Proof", /macallan.*110 proof/i],
		["Arran Quarter Cask Bothy", /arran.*(bothy|quarter cask)/i],
		["Arran Sherry Cask Bodega", /arran.*bodega/i],
		["Lochlea CS", /lochlea.*cask strength/i],
		["Raasay CS", /raasay.*cask strength/i],
		["Ardnahoe CS", /ardnahoe.*cask strength/i],
		["Ncnean CS", /ncnean.*cask strength/i, /sponge/i],
		["Tomatin CS", /tomatin.*cask strength/i],
		["Tullibardine Murray", /tullibardine.*murray.*cask strength/i],
	],
};

const i = process.argv.indexOf("--root");
const root = path.resolve(i < 0 ? process.cwd() : process.argv[i + 1]);
const n = process.argv.indexOf("--now");
const { items, days, dates, canon } = loadHistory({ root, now: n < 0 ? Date.now() : Date.parse(process.argv[n + 1]), warn: console.error });
for (const it of items) it.stores = [...it.st.values()].filter((a) => a[days - 1] > 0).length;
const shortest = (it) => [...it.names].sort((a, b) => Number(a === a.toUpperCase()) - Number(b === b.toUpperCase()) || a.length - b.length).find((x) => x.length > 10) ?? it.names[0];

const draft = {};
for (const [id, list] of Object.entries(PATTERNS)) {
	const kind = id === "gin" || id === "rum" ? id : "whisky";
	draft[id] = list
		.map(([name, re, not]) => ({
			name,
			items: items.filter(
				(it) => it.kind === kind && !(kind === "whisky" && it.indie) && !it.odd && it.stores > 0 && it.names.filter((x) => re.test(x) && !not?.test(x)).length >= 0.5 * it.names.length,
			),
		}))
		.filter((x) => x.items.length > 0);
}
if (process.argv.includes("--draft")) {
	for (const [id, rows] of Object.entries(draft)) {
		console.log(`\t${id}: [`);
		for (const r of rows) console.log(`\t\t[${JSON.stringify(r.name)}, ${JSON.stringify(r.items.map((it) => it.key))}],`);
		console.log("\t],");
	}
	process.exit(0);
}

const byKey = new Map(items.map((it) => [it.key, it]));
const rejected = new Set(NOT_IN_INDEX.map(canon));
for (const x of INDEXES.filter((q) => q.bottles)) {
	const have = new Set(x.bottles.flatMap((b) => b.skus.map(canon)));
	const missing = draft[x.id].flatMap((r) => r.items.map((it) => [r.name, it])).filter(([, it]) => it.stores >= 5 && !have.has(it.key) && !rejected.has(it.key));
	const gone = x.bottles.filter((b) => b.skus.every((s) => !(byKey.get(canon(s))?.stores > 0)));
	console.log(`${x.label}: ${x.bottles.length} listed, ${gone.length} not in stock anywhere${gone.length ? ` (${gone.map((b) => b.name).join("; ")})` : ""}`);
	for (const [name, it] of missing) console.log(`  ADD?  ${name}  ${it.key}  ${it.stores} stores  "${shortest(it)}"`);
}
const seen = new Map();
for (const x of INDEXES.filter((q) => q.bottles && q.id !== "gin" && q.id !== "rum")) {
	for (const b of x.bottles) for (const s of b.skus.map(canon)) {
		if (seen.has(s) && seen.get(s) !== x.id) console.log(`  IN TWO INDEXES  ${b.name}  ${s}: ${seen.get(s)} and ${x.id}`);
		seen.set(s, x.id);
	}
}

const live = items.filter((it) => it.stores > 0 && !it.odd && !it.indie);
const print = (title, m) => {
	console.log(`${title}: ${m.length}`);
	for (const it of m.sort((a, b) => b.stores - a.stores)) console.log(`  ${it.key}  ${it.stores} stores  "${shortest(it)}"`);
};

// The patterns above only know bottles that are already listed. These are the common ones no list has.
const listed = new Set(INDEXES.filter((x) => x.bottles).flatMap((x) => x.bottles.flatMap((b) => b.skus.map(canon))));
const unlisted = (min, rule) => live.filter((it) => it.stores >= min && rule(it) && !it.special && !listed.has(it.key) && !rejected.has(it.key));
const malt = (it) => it.scotch && SCOTCH_BRANDS.has(it.brand);
print("NEW? gin on no list, 20+ stores", unlisted(20, (it) => it.kind === "gin"));
print("NEW? rum on no list, 20+ stores", unlisted(20, (it) => it.kind === "rum"));
print("NEW? NAS on no list, 10+ stores", unlisted(10, (it) => malt(it) && it.age === null && !it.caskStrength));
print("NEW? cask strength on no list, 8+ stores", unlisted(8, (it) => malt(it) && it.caskStrength));

const s = process.argv.indexOf("--since");
if (s >= 0) {
	const from = dates.findIndex((d) => d >= process.argv[s + 1]);
	if (from < 0) throw new Error(`--since ${process.argv[s + 1]}: the history ends ${dates[days - 1]}`);
	const fresh = live.filter((it) => [...it.st.values()].every((a) => a.findIndex((v) => v > 0) === -1 || a.findIndex((v) => v > 0) >= from));
	const says = (re) => (it) => it.names.some((x) => re.test(x));
	print("ONE-OFF? add to SPECIAL if so", fresh.filter((it) => it.scotch && !it.special && says(/edition|limited|release|collection|series|festival|celebrat|tribute|\bx\b/i)(it)));
	print("INDIE? add to BOTTLERS or SMALL_BOTTLERS if so", fresh.filter((it) => it.scotch && ((it.brand === null && it.stores > 1) || says(/\bcask (no|#|\d)|\bbarrel (no|#)|#\s?\d{3,}|hogshead|\b\d+ bottles/i)(it))));
	print("BLEND? add to BLEND if so", fresh.filter((it) => it.scotch && says(/blend/i)(it)));
}

for (const kind of ["whisky", "gin", "rum"]) {
	const m = live.filter((it) => it.kind === kind);
	const spots = (v) => v.reduce((q, it) => q + it.stores, 0);
	const none = m.filter((it) => it.brand === null);
	const words = new Map();
	for (const it of none) {
		const w = shortest(it).toLowerCase().split(/\s+/).slice(0, 2).join(" ");
		words.set(w, (words.get(w) || 0) + it.stores);
	}
	console.log(`${kind}: ${((100 * spots(none)) / spots(m)).toFixed(1)}% of shelf spots have no brand. Biggest: ${[...words].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([w, c]) => `${w} ${c}`).join(", ")}`);
}
const used = new Set(items.map((it) => it.brand));
console.log("brands matching nothing:", BRANDS.map((b) => b[0]).filter((b) => !used.has(b)).join(", ") || "none");
