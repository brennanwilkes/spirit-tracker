// Search aliases, two kinds. Search uses them through search_text.js, never directly.
// Scope and rulings: docs/gm-search-aliasing.md. After any edit run `node tools/check_search_aliases.mjs`.
//
// 1. SEARCH_ALIASES, two-way: every way of writing one bottler or range collapses to one synthetic token on both sides of the
//    match. Detection runs on the RAW text, because normSearchText turns "G&M" into "g m", which is indistinguishable
//    from any other two letters.
//    - spellings: full names. Index side tags the group; query side REPLACES the spelling with the token, so
//      "g&m macallan" searches ["gordonmacphail", "macallan"].
//    - queryOnly: abbreviations too ambiguous to tag a listing with, but clear as a query.
//    - markers: index-only evidence (ranges, house brands, url slugs). Never applied to a query: "speymalt" must stay a
//      plain search. `unless` drops the marker when the group's text also matches it.
//    A token is the full name without spaces, so a half-typed name ("hunter lai") still matches it as a substring.
//    A bottler alias covers products carrying its brand, never the distillery it owns (no Benromach rule).
// 2. PARENTS, one-way: "springbank" finds Longrow, "longrow" does not find Springbank.
//
// Raw text is a group's skus, names and urls joined with " | ", so START means "at the start of a name".
// No regex lookbehind here: older iOS Safari cannot parse it and the whole app would fail to load.
const START = String.raw`(?:^|\|\s*)(?:the\s+)?`;

const GORDON_MACPHAIL = {
	token: "gordonmacphail",
	spellings: [
		/\bgordon(?:[\s/+_-]|&|\band\b)*mac[\s-]?phail/i,
		/\bg\s*(?:&amp;|&|\+|\/)\s*m\b/i,
		/\bg\s+and\s+m\b/i,
	],
	queryOnly: [/\bgm\b/i],
	markers: [
		/\bg-m\b/i,
		/\bgm\s+(?:macphails?|cc)\b/i,
		/\bgordan\b/i,
		/\bconnoisseurs?\s*choice\b/i,
		/\bspeymalt\b/i,
		/\bmr\.?\s*george\b/i,
		/\bdistillery\s+labels?\b/i,
		/\bgenerations\b/i,
	],
};

const SEARCH_ALIASES = [
	{ ...GORDON_MACPHAIL, queryOnly: [...GORDON_MACPHAIL.queryOnly, /\bg\s+m\b/i] },
	{
		token: "boutiquey",
		spellings: [/\b(?:that[\s-]+)?boutique[\s-]*y\b(?:[\s-]+whiske?y[\s-]+co(?:mpany)?\b\.?)?/i, /\btbwc/i],
	},
	{
		token: "berrybrosrudd",
		spellings: [/\bberry[\s-]*bro(?:ther)?s?\b\.?(?:[\s-]*(?:&amp;|&|\+|\band\b)?[\s-]*rudd\b)?/i, /\bbbr\b/i],
		queryOnly: [/^\s*berrys\b/i],
		markers: [new RegExp(`${START}berry['’\`]?s\\b`, "i")],
	},
	{
		token: "singlecasknation",
		spellings: [/\bsingle[\s-]+cask[\s-]+nation\b/i, /\bscn\b/i, /\bs\.\s?c\.\s?n\b\.?/i],
	},
	{
		token: "singlemaltsofscotland",
		spellings: [/\b(?:the\s+)?single[\s-]+malts[\s-]+of[\s-]+scotland\b/i, /\bsmos\b/i, /\bs\.\s?m\.\s?o\.\s?s\b\.?/i],
	},
	{ token: "sonsofvancouver", spellings: [/\bsons[\s-]+of[\s-]+van(?:couver)?\b/i, /\bsov\b/i] },
	{ token: "oldmaltcask", spellings: [/\bold[\s-]+malt[\s-]+cask\b/i, /\bomc\b/i] },
	{ token: "xtraoldparticular", spellings: [/\be?xtra[\s-]+old[\s-]+particular\b/i, /\bxop\b/i] },
	{
		token: "hunterlaing",
		spellings: [/\bhunter[\s-]*laing['’`]?s?\b/i],
		markers: [
			/\bold[\s-]+malt[\s-]+cask\b/i,
			/\bomc\b/i,
			{ re: /\bfirst[\s-]+editions?\b/i, unless: /kilchoman|mackmyra|vault/i },
			/\bhepburn/i,
			/\bkill[\s-]+devil\b/i,
			/\bscarabus\b/i,
			new RegExp(`${START}old\\s*(?:&amp;|&|and)\\s*rare\\b`, "i"),
			new RegExp(`${START}sovereign\\b`, "i"),
		],
	},
	{
		token: "douglaslaing",
		spellings: [/\bdouglas[\s-]*laing['’`]?s?\b/i],
		markers: [
			/\bold[\s-]+particular\b/i,
			/\bxop\b/i,
			/\bpremier[\s-]+barrel\b/i,
			/\bclan[\s-]+denny\b/i,
			/\bbig[\s-]+peat\b/i,
			/\btimorous[\s-]+beastie/i,
			/\bscallywag/i,
			/\brock[\s-]+island\b/i,
			/\bepicurean\b/i,
			/\bgauldrons\b/i,
			/\bking[\s-]+of[\s-]+scots\b/i,
			new RegExp(`${START}(?:provenance|dl)\\b`, "i"),
			/\/provenance\b/i,
		],
	},
];

// Spellings of a name the plain search already finds. Only cadenheads: folding every trailing s would turn "gordons"
// (the gin) into "gordon", which also finds Gordon & MacPhail.
const QUERY_REWRITES = [
	[/\bsignatory\s+vintage\b/gi, "signatory"],
	[/\bcadenheads\b/gi, "cadenhead"],
];

// SEARCH ONLY: same distillery is not same bottle, so nothing that links listings may read this table.
// Not tagged: Secret Speyside and Kildalton (no single distillery), Brora (not Clynelish). Patterns see normalised text.
const PARENTS = [
	["highland park", "orkney"], // Scapa is on Orkney too; accepted (owner 2026-10-10)
	["tobermory", "ledaig"],
	["springbank", "longrow|hazelburn|kilkerran"],
	["loch lomond", "inchmoan|inchmurrin|croftengea|inchfad|old rhosdhu"],
	["knockdhu", "an ?cnoc"],
	["balvenie", "burnside"],
	["laphroaig", "williamson"],
	["bruichladdich", "port charlotte|octomore"],
	["macduff", "deveron"],
	["edradour", "ballechin"],
	["ardmore", "ardlair"],
	["glenallachie", "meikle toi?r"],
	["glenmorangie", "westport"],
	["glenfarclas", "glenlitigious"],
	["bunnahabhain", "staoisha"],
	["glenturret", "ruadh m[ah]or"],
	["elixir distillers", "smos|single malts of scotland|port askaig|black tot|elements of islay"],
];

const queryRules = (aliases) =>
	aliases.flatMap((a) => [...a.spellings, ...(a.queryOnly ?? [])].map((re) => [new RegExp(re.source, "gi"), a.token]));

const QUERY_RULES = queryRules(SEARCH_ALIASES);
const LINKER_QUERY_RULES = queryRules([GORDON_MACPHAIL]);

// This runs on every group of the catalog, on phones: one alternation per alias over lower-cased text, because the "i" flag
// is several times slower. So every pattern above must be written in lower case.
const TAG_RULES = SEARCH_ALIASES.map((a) => {
	const markers = a.markers ?? [];
	const always = [...a.spellings, ...markers.filter((m) => m instanceof RegExp)];
	return {
		token: a.token,
		always: new RegExp(always.map((re) => re.source).join("|")),
		guarded: markers.filter((m) => !(m instanceof RegExp)),
	};
});

// Most groups name no bottler: this one scan rules them out. Dropping START only makes it match more.
const ANY_ALIAS = new RegExp(
	SEARCH_ALIASES.flatMap((a) => [...a.spellings, ...(a.markers ?? []).map((m) => (m instanceof RegExp ? m : m.re))])
		.map((re) => re.source.replace(START, "\\b"))
		.join("|"),
);

const PARENT_RULES = PARENTS.map(([parent, children]) => [parent, new RegExp(`\\b(?:${children})`)]);
const ANY_CHILD = new RegExp(`\\b(?:${PARENTS.map(([, children]) => children).join("|")})`);

function replaceAll(raw, rules) {
	let s = String(raw ?? "");
	for (const [re, token] of rules) s = s.replace(re, ` ${token} `);
	return s;
}

/** Synthetic tokens of every bottler or range named in a group's raw text. */
export function searchAliasTokens(raw) {
	const s = String(raw ?? "").toLowerCase();
	if (!ANY_ALIAS.test(s)) return [];
	const out = [];
	for (const { token, always, guarded } of TAG_RULES) {
		if (always.test(s) || guarded.some((m) => m.re.test(s) && !m.unless.test(s))) out.push(token);
	}
	return out;
}

/** Names a bottle can also be searched by, from normalised text. */
export function searchParents(norm) {
	if (!ANY_CHILD.test(norm)) return [];
	return PARENT_RULES.filter(([, re]) => re.test(norm)).map(([parent]) => parent);
}

const ALL_QUERY_RULES = [...QUERY_REWRITES, ...QUERY_RULES];

export function applyQueryAliases(raw) {
	return replaceAll(raw, ALL_QUERY_RULES);
}

/** The same rules as [regex source, token], to be applied in order with the flags "gi": published for the API workers. */
export const PUBLISHED_QUERY_RULES = ALL_QUERY_RULES.map(([re, token]) => [re.source, token]);

/** Gordon & MacPhail only. Frozen: the link model was trained on it (see tokenizeQuery in sku.js). */
export function applyLinkerQueryAliases(raw) {
	return replaceAll(raw, LINKER_QUERY_RULES);
}
