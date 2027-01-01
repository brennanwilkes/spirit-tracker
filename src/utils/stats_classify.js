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

/**
 * Independent bottlers, for the Indie brand map and the sell-out curves: [name, pattern over one store name]. A bottler's ranges, house
 * brands and abbreviations count as the bottler, because many listings show nothing else. The first matching row wins.
 * The search box has its own table for the bigger ones (viz/app/search_aliases.js); tools/check_search_aliases.mjs compares the two.
 */
const BOTTLERS = [
	["Signatory", /signatory/i],
	["Gordon & MacPhail", /gordon ?(&|and|\/)? ?mac ?phail|\bg ?(&|and) ?m\b|\bgm (macphail|cc\b)|connoisseurs? choice|speymalt|mr\.? george/i],
	["Cadenhead", /cadenhead/i],
	[
		"Douglas Laing",
		/douglas laing|old particular|\bxop\b|^provenance|^dl\b|premier barrel|clan denny|big peat|timorous beastie|scallywag|rock island|epicurean|gauldrons|king of scots/i,
	],
	[
		"Hunter Laing",
		/hunter laing|old malt cask|\bomc\b|^(?!.*(kilchoman|mackmyra|vault)).*first editions?\b|hepburn|kill devil|scarabus|^(the )?(old (&|and) rare|sovereign)\b/i,
	],
	["Duncan Taylor", /duncan taylor|^dt\b|^octave\b|black bull/i],
	["Berry Bros", /berry bro|^(the )?berry'?s\b|\bbbr\b/i],
	["Adelphi", /adelphi/i],
	// Black Tot is Elixir's too, but it is a rum brand with its own price line, which leaves indie bottles out
	["Elixir Distillers", /elixir dist|single malts of scotland|\bsmos\b|s\. ?m\. ?o\. ?s\b|port askaig|elements of islay|macbeth act/i],
	["North Star", /north star/i],
	["Boutique-y", /boutique-? ?y\b|\btbwc/i],
	["Blackadder", /blackadder/i],
	["Carn Mor", /carn mor|strictly (limited|lmt|ltd)/i],
	["Cooper's Choice", /cooper'?s choice/i],
	["James Eadie", /james eadie/i],
	["Thompson Bros", /thompson bros/i],
	["Claxton", /claxton/i],
	["Dram Mor", /dram mor/i],
	["Little Brown Dog", /little brown dog/i],
	["Murray McDavid", /murray mcdavid/i],
	["Rattray", /rattray|stronachie/i],
	["Chieftain", /chieftain/i],
	["Decadent Drinks", /decadent dr|(whisky|westie|rum|islay|orkney) ?sponge|whiskyland|equinox (&|and) solsti|old orkney|teuchter|candlekitty/i],
	["Single Cask Nation", /single cask nation|\bscn\b|s\. ?c\. ?n\b/i],
	["Living Souls", /living souls/i],
	["Moonbroch", /moonbroch/i],
	["Master of Malt", /master of malt|^mom\b/i],
	["Brave New Spirits", /brave new spirits/i],
	["The Whisky Agency", /whiske?y agency|the\s+agency|\btwa\b(?! cask)/i],
	["Wemyss", /wemyss/i],
	["Bedford Park", /bedford park/i],
	["Rest & Be Thankful", /rest (&|and) be? ?thankful|^rest (&|and) b\b/i],
];
/** Too few bottles for a tile of their own. */
const SMALL_BOTTLERS = /whisky jury|jack wiebers|whisky corner|dumangin|^red cask|ldnrtwa|^archive aberlour|wilson (&|and) morgan|samaroli|maltbarn|valinch|watt whisky|lagmore|fruitful spirits|sansibar|whiske?y blues|the blues|\bfable\b|wormtub|seaweed (&|and) aeons|aerolite|liquid treasures|dramfools|cut point|tri carragh|rare find|violets|la maison du|mac talla|house of hazelwood|jack o barrel|ferg (&|and) harris/i;
const INDIE = new RegExp([...BOTTLERS.map(([, re]) => re), SMALL_BOTTLERS].map((re) => re.source).join("|"), "i");

const bottlerOf = (names) => BOTTLERS.find(([, re]) => names.some((n) => re.test(n)))?.[0] ?? null;

const BLEND = /johnnie walker|chivas|ballantine|royal salute|dewar|grant'?s|famous grouse|blended|whyte|islay mist|lismore|j&b|cutty|catto|old parr|buchanan|hankey|deluxe|bell'?s|scarabus|white heather|compass box|turntable|great king st|robert burns blend|label/i;
const NOT_SCOTCH = /gibson|crown royal|high west|crn57|irish|bourbon|rye|canad|japan|kavalan|amrut|paul john|welsh|penderyn|bushmills|redbreast|teeling|jameson|india|taiwan|australia|starward|midleton|\brum\b(?! (cask|barrel|finish|wood))|knappogue|writers|tullamore|kentucky|american|glen breton|shelter point|two brewers|lohin|macaloney|yamazaki|hakushu|hibiki|nikka|stalk|sweden|mackmyra|english|gold cock|armorik|kornog|breton|nomad outland|shinobu|masahiro|millstone|bimber|wiser|alberta|great plains|century reserve|whistle ?pig|barrell craft|knob creek|pike creek|el dorado|grace o|temple bar|dutch|barr an uisce/i;
const OTHER_COUNTRY = /bourbon|tennessee|jack daniel|jim beam|maker'?s mark|buffalo trace|kentucky|american|bulleit|woodford|whistle ?pig|wild turkey|knob creek|straight rye|michter|weller|blanton|evan williams|elijah craig|canad|crown royal|wiser|forty creek|alberta|lot (no\.? ?)?40|gibson|black velvet|seagram|pendleton|shelter point|macaloney|two brewers|bearface|irish|jameson|bushmills|redbreast|tullamore|teeling|midleton|powers|(green|yellow|red|blue) spot|proper (no|twelve)|japan|suntory|nikka|yamazaki|hakushu|hibiki|chichibu|ichiro|toki|yoichi|miyagikyo|mars |akashi/i;
/** Says so, or is bottled under 40%, which whisky may not be. "46.25%" and "35% Sherry + 65% Bourbon" are neither. */
const FLAVOURED = /flavou?red|(?<![\d.])[1-3]\d(\.\d+)?\s*(%|abv\b)(?=\s*($|[^a-z\s]|abv|alc|vol))/i;
const ODD_SIZE = /\b(50|100|200|350|375|500)\s*ml|mini|gift|\bset\b|pack|1\.14|1\.75|1\.5 ?l|\b1 ?l(itre|iter|t)?\b|1000 ?ml|1140|1750|combo|bundle/i;
const ODD_VOLUME = /\b(50|100|200|350|375|500|1000|1140|1750)\s*ml|1\.14|1\.75|1\.5 ?l|\b1 ?l(itre|iter|t)?\b/i;
const FULL_BOTTLE = /\b7[05]0\s*ml|\b70 ?cl|\b0?\.7[05]? ?l\b/i;
/** One-off bottlings of a regular brand. "Edition" alone is no sign: Distillers Edition and Planteray XO 20th Anniversary are always around. */
const SPECIAL = /single cask(?! strength)|family casks?\b|^glenfarclas fc\b|limited edition|special edition|aston martin|game of thrones|anthology|(?<!20th\)? )anniversary|ian hunter|fire edition|provence|jamaica (rum )?edition|collector|exclusive|year of the|f[eè]is ile|diamonds are|pauil?lac|malbec|cadillac/i;
const CASK_STRENGTH = /cask strength|a'?bunadh|\b105\b|batch strength|natural strength|full proof|special release|lagavulin.*\b12\b.*20[12]\d|clynelish.*\b12\b.*2022|110 proof|\b(5[4-9]|6\d)(\.\d+)? ?%? ?abv/i;

// "Solist Bourbon Cask" is not American
const AMERICAN = /bourbon(?!\W*(casks?|oak|wood|finish|matured|barrels?(?! (proof|strength)))\b)|tennessee|kentucky|jack daniel|jim beam|maker'?s mark|buffalo trace|bulleit|woodford|whistle ?pig|wild turkey|russell'?s reserve|knob creek|michter|weller|blanton|evan williams|elijah craig|eagle rare|e\.? ?h\.? ?taylor|\bstagg\b|van winkle|larceny|bernheim|old forester|booker|little book|baker'?s|blood oath|penelope|four roses|old grand|high west|heaven hill|angel'?s envy|barrell|remus|1792|chicken cock|clyde may|smoke wagon|uncle nearest|blackened|silverbelly|basil hayden|rare character|bomberger|shenk|bardstown|westland|balcones|rossville|puncher'?s chance|mot[oö]rhead|rittenhouse|sazerac|sagamore|new riff|templeton|pikesville|redemption|redwood empire|rabbit hole|peerless|overholt|old ezra|ezra brooks|yellowstone|james e\.? pepper|old ?pepper|buzzard'?s roo|boulder (spirits|american|bottled)|copperworks|catoctin|stellum|still austin|lost lantern|wilderness trail|woody creek|laws (rye|san luis)|blue run|brothers bond|doc swin|dry fly|koval|kings county|jaywalk|ragtime|nelson bros|minor case|milam|j\. henry|old potrero|rogue straight|rebel yell|bull run|st\.? george|the senator|yellow rose|rough rider|reservoir|cedar ridge|courage (&|and) conviction|tin ?cup|amador|wheelhorse|cooperstown|slaughter house|hirsch|291 colorado|creek water|casey jones/i;

/** kind: "whisky" | "gin" | "rum". `scotch` = official single malt Scotch; `scotchBlend` = blended Scotch. Neither includes indie bottlings. */
function classify(names, kind) {
	const smws = share(names, SMWS) > 0.3;
	const indie = smws || share(names, INDIE) > 0.15;
	const fromScotland = kind === "whisky" && !indie && share(names, NOT_SCOTCH) < 0.2 && share(names, OTHER_COUNTRY) < 0.2;
	const blend = share(names, BLEND) >= 0.3;
	return {
		brand: brandOf(names),
		age: ageOf(names),
		smws,
		indie,
		// most stores leave the size out, so the names that do state one decide
		odd: share(names, ODD_SIZE) > 0.34 || share(names, ODD_VOLUME) > share(names, FULL_BOTTLE),
		special: !indie && share(names, SPECIAL) >= 0.25,
		flavoured: names.some((n) => FLAVOURED.test(n)),
		caskStrength: share(names, CASK_STRENGTH) > 0.4,
		scotch: fromScotland && !blend,
		scotchBlend: fromScotland && blend,
		american: kind === "whisky" && share(names, AMERICAN) >= 0.5,
	};
}

module.exports = { fold, share, classify, SMWS, BOTTLERS, bottlerOf };
