"use strict";

/**
 * Bottle classifiers for #/stats, shared by tools/build_viz_stats.mjs and tools/check_stats_lists.mjs.
 * Every rule votes over ALL store names of a bottle, because any single store's name can be wrong or bare.
 */
const { BRANDS } = require("./brands");

const fold = (s) =>
	String(s)
		.replace(/&amp;/g, "&")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[’`]/g, "'");

const BRAND_RES = BRANDS.map(([name, parts]) => [
	name,
	new RegExp(`\\b(${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})('?s)?(?=$|[^a-z])`, "i"),
]);

/** Fraction of a bottle's store names that match. */
const share = (names, re) => names.filter((n) => re.test(n)).length / names.length;

function brandOf(names) {
	let best = null;
	let most = 0;
	for (const [name, re] of BRAND_RES) {
		const n = names.filter((x) => re.test(x)).length;
		if (n > most) {
			most = n;
			best = name;
		}
	}
	return best;
}

/** Age statement most of the names carry, or null. */
function ageOf(names) {
	const votes = new Map();
	let n = 0;
	for (const x of names) {
		const m = x.match(/\b(\d{1,2})\s*[- ]?\s*(?:y(?:ea)?rs?\b|yo\b|y\.o|year)/i);
		if (m === null) continue;
		votes.set(Number(m[1]), (votes.get(Number(m[1])) || 0) + 1);
		n++;
	}
	const top = [...votes].sort((a, b) => b[1] - a[1])[0];
	return top !== undefined && top[1] >= 0.7 * n && n >= 0.4 * names.length ? top[0] : null;
}

const SMWS = /smws|scotch malt whisky society/i;
const INDIE = /signatory|gordon (&|and) macphail|\bg&m\b|cadenhead|duncan taylor|douglas laing|old particular|old malt cask|hunter laing|boutique-?y|berry bro|adelphi|single malts of scotland|elixir dist|north star|blackadder|murray mcdavid|wemyss|carn mor|chieftain|provenance|first editions|connoisseurs choice|james eadie|claxton|thompson bros|(whisky|westie|rum|islay|orkney) ?sponge|whiskyland|maltbarn|samaroli|wilson (&|and) morgan|rattray|cooper'?s choice|dram mor|valinch|watt whisky|little brown dog|living souls|lagmore|decadent d|equinox (&|and) solstice|teuchter|old orkney|single cask nation|moonbroch|brave new spirits|hepburn'?s|master of malt|the\s+agency|fruitful spirits|sansibar|whiske?y blues|the blues|\bfable\b|wormtub|seaweed (&|and) aeons|aerolite|liquid treasures|dramfools|cut point|tri carragh|macbeth act|bedford park|rare find|smos |\bxop\b|xtra old particular|port askaig|violets|la maison du|mac talla|house of hazelwood|black bull|jack o barrel|ferg (&|and) harris/i;
const BLEND = /johnnie walker|chivas|ballantine|royal salute|dewar|grant'?s|famous grouse|blended|whyte|islay mist|lismore|j&b|cutty|catto|old parr|buchanan|hankey|deluxe|bell'?s|scarabus|label/i;
const NOT_SCOTCH = /gibson|crown royal|high west|crn57|irish|bourbon|rye|canad|japan|kavalan|amrut|paul john|welsh|penderyn|bushmills|redbreast|teeling|jameson|india|taiwan|australia|starward|midleton|rum\b|knappogue|writers|tullamore|kentucky|american|glen breton|shelter point|two brewers|lohin|macaloney|yamazaki|hakushu|hibiki|nikka|stalk|sweden|mackmyra|english|gold cock|armorik|kornog|breton|nomad outland|shinobu|masahiro|millstone|bimber|wiser|alberta|great plains|century reserve|whistle ?pig|barrell craft|knob creek|pike creek|el dorado|grace o|temple bar|dutch/i;
const OTHER_COUNTRY = /bourbon|tennessee|jack daniel|jim beam|maker'?s mark|buffalo trace|kentucky|american|bulleit|woodford|whistle ?pig|wild turkey|knob creek|straight rye|michter|weller|blanton|evan williams|elijah craig|canad|crown royal|wiser|forty creek|alberta|lot (no\.? ?)?40|gibson|black velvet|seagram|pendleton|shelter point|macaloney|two brewers|bearface|irish|jameson|bushmills|redbreast|tullamore|teeling|midleton|powers|(green|yellow|red|blue) spot|proper (no|twelve)|japan|suntory|nikka|yamazaki|hakushu|hibiki|chichibu|ichiro|toki|yoichi|miyagikyo|mars |akashi/i;
const ODD_SIZE = /\b(50|100|200|350|375|500)\s*ml|mini|gift|\bset\b|pack|1\.14|1\.75|1\.5 ?l|\b1 ?l(itre|iter|t)?\b|1000 ?ml|1140|1750|combo|bundle/i;
const CASK_STRENGTH = /cask strength|a'?bunadh|\b105\b|batch strength|natural strength|full proof|special release|lagavulin.*\b12\b.*20[12]\d|clynelish.*\b12\b.*2022|110 proof|\b(5[4-9]|6\d)(\.\d+)? ?%? ?abv/i;

/** kind: "whisky" | "gin" | "rum". `scotch` = official single malt Scotch, i.e. not a blend or an indie bottling. */
function classify(names, kind) {
	const smws = share(names, SMWS) > 0.3;
	const indie = smws || share(names, INDIE) > 0.15;
	return {
		brand: brandOf(names),
		age: ageOf(names),
		smws,
		indie,
		odd: share(names, ODD_SIZE) > 0.34,
		caskStrength: share(names, CASK_STRENGTH) > 0.4,
		scotch: kind === "whisky" && !indie && share(names, BLEND) < 0.3 && share(names, NOT_SCOTCH) < 0.2 && share(names, OTHER_COUNTRY) < 0.2,
	};
}

/** Independent bottlers, for the Indie brand map and the sell-out curves. */
const BOTTLERS = [
	["Signatory", /signatory/i],
	["Gordon & MacPhail", /gordon (&|and) macphail|\bg&m\b/i],
	["Cadenhead", /cadenhead/i],
	["Douglas Laing", /douglas laing|old particular|provenance/i],
	["Hunter Laing", /hunter laing|old malt cask|first editions/i],
	["Duncan Taylor", /duncan taylor/i],
	["Berry Bros", /berry bro/i],
	["Adelphi", /adelphi/i],
	["Single Malts of Scotland", /single malts of scotland|elixir/i],
	["North Star", /north star/i],
	["Boutique-y", /boutique-?y/i],
	["Blackadder", /blackadder/i],
	["Carn Mor", /carn mor/i],
	["Cooper's Choice", /cooper'?s choice/i],
	["James Eadie", /james eadie/i],
	["Thompson Bros", /thompson bros/i],
	["Claxton", /claxton/i],
	["Dram Mor", /dram mor/i],
	["Little Brown Dog", /little brown dog/i],
	["Murray McDavid", /murray mcdavid/i],
	["Rattray", /rattray/i],
	["Chieftain", /chieftain/i],
	["Decadent Drinks", /decadent dr|(whisky|westie|rum|islay|orkney) ?sponge|whiskyland|equinox (&|and) solsti|old orkney|teuchter|candlekitty/i],
	["Single Cask Nation", /single cask nation/i],
	["Living Souls", /living souls/i],
	["Moonbroch", /moonbroch/i],
	["Master of Malt", /master of malt/i],
	["Brave New Spirits", /brave new spirits/i],
	["The Agency", /the\s+agency/i],
	["Hepburn", /hepburn/i],
	["Port Askaig", /port askaig/i],
	["Wemyss", /wemyss/i],
	["Bedford Park", /bedford park/i],
];

module.exports = { fold, share, classify, SMWS, BOTTLERS };
