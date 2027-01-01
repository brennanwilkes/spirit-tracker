// viz/app/spirit_types.js
// Taxonomy: maps raw store category keys → top-level spirit types for filtering.

export const SPIRIT_TYPE_LIST = [
	{ id: "rum",    label: "Rum" },
	{ id: "whisky", label: "Whisky" },
	{ id: "gin",    label: "Gin" },
];

const CATEGORY_TO_TYPES = {
	// ── Rum ──────────────────────────────────────────────────────────────────
	"rum":                          ["rum"],
	"rum-cane-spirit":              ["rum"],
	"spirits-rum":                  ["rum"],

	// ── Whisky (all variants, including scotch/bourbon/canadian/etc.) ─────────
	"whisky":                       ["whisky"],
	"whisky-whiskey":               ["whisky"],
	"spirits-whiskey":              ["whisky"],
	"american-whiskey":             ["whisky"],
	"bourbon-whiskey":              ["whisky"],
	"canadian-whisky":              ["whisky"],
	"canadian-whiskey":             ["whisky"], // sierrasprings naming
	"irish-whiskey":                ["whisky"], // sierrasprings naming
	"world-whisky":                 ["whisky"],
	"scotch":                       ["whisky"],
	"scotch-whisky":                ["whisky"],
	"scotch-whisky-single-malt":    ["whisky"], // sierrasprings naming
	"scotch-selections":            ["whisky"],
	"scottish-blends":              ["whisky"],
	"scottish-single-malts":        ["whisky"],
	"single-malt-whisky":           ["whisky"],
	"spirits-scotch":               ["whisky"],
	"whiskey-scotch":               ["whisky"],

	// ── Gin ──────────────────────────────────────────────────────────────────
	"gin":                          ["gin"],
	"spirits-gin":                  ["gin"], // ARC / Strath naming convention

	// ── Mixed rum+whisky DBs (allowUrl-filtered at scrape time) ─────────────
	"spirits-liquor":               ["rum", "whisky"], // sierrasprings: URL-filtered to rum|whiskey
	"all-minus-gin-tequila-mezcal": ["rum", "whisky"], // maltsandgrains: specialist rum/whisky store

	// ── 2026-12 launch stores. Bare country keys are "Whisky <country>" shelves. Their mixed shelves
	// (mickeys, minis, island, premium, craft…) stay out: only the other listings of a group type those. ──
	"whiskey":                      ["whisky"],
	"whiskywhiskey":                ["whisky"],
	"canadianwhisky":               ["whisky"],
	"canadian":                     ["whisky"],
	"canada":                       ["whisky"],
	"canadaus":                     ["whisky"],
	"rye":                          ["whisky"],
	"bourbon":                      ["whisky"],
	"usa":                          ["whisky"],
	"us-whiskey":                   ["whisky"],
	"irish":                        ["whisky"],
	"ireland":                      ["whisky"],
	"singlemalt":                   ["whisky"],
	"japanese":                     ["whisky"],
	"japanese-whisky":              ["whisky"],
	"japan":                        ["whisky"],
	"spiritjapan":                  ["whisky"],
	"asia":                         ["whisky"],
	"europe":                       ["whisky"],
	"other-whisky":                 ["whisky"],
	"chain-whisky":                 ["whisky"],
	"rum-white":                    ["rum"],
	"rum-light":                    ["rum"],
	"rum-dark":                     ["rum"],
	"rum-flavoured":                ["rum"],
	"chain-rum":                    ["rum"],
	"chain-gin":                    ["gin"],

	// ── Whisky-only catch-all DBs (confirmed by scraper filters or content) ──
	"fine-rare":                    ["whisky"], // sierrasprings fine & rare = premium whisky
	"other":                        ["whisky"], // sierrasprings: whisky rescue by allowUrl; other stores: see resolveItemSpiritTypes()

	// ── sierrasprings "spirits": unfiltered catch-all DB.
	// Contains rum, whisky, gin, tequila, vodka, liqueurs, etc. Classified
	// per-item by URL slug in resolveItemSpiritTypes(); listed here so the
	// key is "known" — value is unused.
	"spirits":                      [],
};

/**
 * Map a raw category key to spirit type ids.
 * Returns null for unclassifiable categories.
 * @param {string} categoryKey
 * @returns {string[]|null}
 */
export function categoryToSpiritTypes(categoryKey) {
	const k = String(categoryKey || "").toLowerCase().trim();
	return CATEGORY_TO_TYPES[k] || null;
}

// ── Signals used for per-item classification of mixed-category DBs ───────────

// Rum finish patterns: "rum" or "rhum" followed by a cask/finish keyword within
// 25 chars. These indicate a WHISKY finished in rum casks, not an actual rum.
// "fnsh" catches URL slug abbreviations like "rum-fnsh"; "fin" and "brl" are cut-off store names.
const _RUM_FINISH = /\b(rum|rhum)\b.{0,25}\b(casks?|fin|finish(?:ed)?|fnsh|barrels?|brl|barrique)\b/i;

// Primary rum keyword (includes rhum agricole).
const _RUM = /\b(rum|rhum)\b/i;

// Whisky co-signals used to confirm a RUM_FINISH match is really a whisky.
// "peated" is unambiguous (no peated rums exist).
const _WHISKY_CO = /\b(whisk(?:e)?y|scotch|single malt|blended malt|bourbon|rye|peated|islay|speyside|highland|lowland|campbeltown|irish|japanese|glen\w*|cardhu\w*)\b/i;

// Rum brand list for products that omit "rum" in name/URL. Extended over time
// as cross-category classifier audits surface new misclassified brands.
const _RUM_BRANDS = /\b(appleton|captain mo(?:rgan)?|havana (?:club|seleccion)|flor de cana|lemon hart|new yarmouth|caroni|mount gay|doorly'?s|foursq\w+|worthy park|hampden|long pond|river antoine|clairin|angostura|paranubes|el dorado|diplomatico|zacapa|plantation|planteray|velier|rum sponge|bumbu|brugal|bacardi|black tot|sailor jerry|kraken|zaya|lamb'?s|dictador|navy island|smith\s*&\s*cross|asta morris|valinch\s*&\s*mallet|boutique-?y rum|alambique|dram mor|quarterdeck|maman brigitte|twin fin|clarendon|epris)\b/i;

// Gin brands on the mixed "other" shelves, whose short names often leave out "gin".
const _GIN_BRANDS = /\b(tanqueray|bombay|hendricks?|botanist|roku|wallflower)\b/i;

// Secondary rum signals: country-of-origin bottlings that are virtually never
// whisky, plus rum-specific terminology. Only counted when there is no whisky
// signal in the same name (see resolveItemSpiritTypes maltsandgrains branch).
const _RUM_ORIGIN = /\b(jamaica|jamaican|guyana|guyanese|trinidad|trinidadian|barbados|fiji|fijian|haiti|haitian|grenada|nicaragua|venezuela|cuban|guadeloupe|martinique|st\.?\s*lucia|panama(?:nian)?|antigua|mauritius|dominican|south pacific)\b/i;
const _RUM_KEYWORDS = /\b(aguardiente|rhum agricole|agricole|solera|cachaca|caña|cana de azucar)\b/i;

// Generic name-override signals. These detect a spirit type from the product
// name itself, regardless of the store's category. Used as a final pass to
// correct miscategorisations at single-type-category stores (e.g. craftcellars
// filing a gin under whisky, ARC filing Aqua Vitae under gin, sierraspring's
// spirits catch-all routing bourbon via a /rum/ URL slug).
const _GIN_NAME      = /\bgin\b/i;
const _GIN_AS_FINISH = /\bgin\b\s*(?:cask|finish(?:ed)?|barrel)/i;
const _WHISKY_NAME   = /\b(whisk(?:e)?y|scotch|single malt|bourbon|rye whisk|rye sloe gin|aqua vitae|kilkerran|jameson|irishman|smokehead|lost lantern|white owl|bruichladdich|glenlivet|glenmorangie|macallan|glenallachie)\b/i;
// "tbrc" (That Boutique-y Rum Company) has no closing \b: stores run it into the next word.
const _RUM_NAME      = /\b(?:(?:rum|rhum|clarendon|epris|caroni|appleton estate|mount gay|flor de cana)\b|tbrc)/i;

// Whisky words that do not say what is in the bottle: a cask type on a rum, and two bottlers who also bottle rum.
const _NOT_WHISKY = /\bex[- ]bourbon\b|\b(?:bourbon|whisk(?:e)?y|rye)\s+(?:casks?|barrels?|brl|finish(?:ed)?|fnsh)\b|\bwhisky (?:jury|agency)\b/gi;

/**
 * Per-item spirit type resolution. Narrows ambiguous categories using the item
 * name and URL. Single-type and unclassifiable categories pass straight through.
 *
 * Two stores have genuinely mixed DBs:
 *
 * - maltsandgrains__all-minus-gin-tequila-mezcal: whisky-primary (573 vs 14 rum).
 *   Product slugs are distillery + age, so URL alone is insufficient. Uses name +
 *   URL with rum-finish suppression logic (mirrors craftcellars.js classifyCraftProduct).
 *
 * - sierrasprings__spirits-liquor: scraper URL-filters to rum|whiskey slugs, so URL
 *   alone works. One genuinely ambiguous item stays ["rum","whisky"].
 *
 * @param {string} categoryKey
 * @param {string} [url]
 * @param {string} [name]
 * @returns {string[]|null}
 */
export function resolveItemSpiritTypes(categoryKey, url, name) {
	const k = String(categoryKey || "").toLowerCase().trim();

	// Malts & Grains catch-all: whisky-dominant DB with ~14 rum items mixed in.
	// Apply rum signals with rum-finish suppression. Strong (primary) signals
	// are the word "rum" or a rum-only brand; weak (secondary) signals are
	// country-of-origin bottlings and rum-specific keywords, which only count
	// when there is no whisky term anywhere in the name.
	// "other" is whisky at Sierra Springs, but a mixed shelf at John B and Crown Cellars.
	const mixedOther = k === "other" && !/sierraspringsliquor/i.test(String(url || ""));
	if (k === "all-minus-gin-tequila-mezcal" || mixedOther) {
		// John B prefixes delisted bottles with "DNR", "LDNR", "SDNR" or "BDNR", often with no space.
		name = String(name || "").replace(/^[LSB]?DNR\s*/, "");
		const t = `${name} ${String(url || "")}`.toLowerCase();
		if (mixedOther && _GIN_BRANDS.test(t)) return ["gin"];
		const hasRumPrimary   = _RUM.test(t) || _RUM_BRANDS.test(t);
		const hasRumSecondary = _RUM_ORIGIN.test(t) || _RUM_KEYWORDS.test(t);
		const hasRumFinish    = _RUM_FINISH.test(t);
		const hasWhiskyCo     = _WHISKY_CO.test(t);
		const rumFinishOnly   = (hasRumPrimary || hasRumSecondary) && hasRumFinish && hasWhiskyCo;
		const isRum = (hasRumPrimary && !rumFinishOnly)
		           || (hasRumSecondary && !hasWhiskyCo);
		return _applyNameOverride(isRum ? ["rum"] : ["whisky"], name);
	}

	// Sierra Springs "spirits" catch-all: URL slug after /shop/spirits/<slug>/
	// is unreliable (the store routes some bourbons through /spirits/rum/).
	// Use slug only as a fallback; the generic name override below corrects
	// it when the product name clearly identifies the spirit type.
	if (k === "spirits") {
		const u = String(url || "").toLowerCase();
		const m = u.match(/\/shop\/spirits\/([^/]+)\//);
		const slug = m ? m[1] : "";
		if (!slug) return _applyNameOverride(null, name);
		let base = null;
		if (/^rum\b|^rum-/.test(slug)) base = ["rum"];
		else if (/^gin\b|^gin-/.test(slug)) base = ["gin"];
		else if (/whisky|whiskey|scotch|bourbon|rye/.test(slug)) base = ["whisky"];
		return _applyNameOverride(base, name);
	}

	// Sierra Springs spirits-liquor: URL slug reliably says rum or whiskey.
	if (k === "spirits-liquor") {
		const u = String(url || "").toLowerCase();
		const hasRum    = /\brum\b/.test(u);
		const hasWhisky = /\bwhisk/.test(u);
		if (hasRum && !hasWhisky) return _applyNameOverride(["rum"], name);
		if (hasWhisky && !hasRum) return _applyNameOverride(["whisky"], name);
		return ["rum", "whisky"]; // genuinely ambiguous (1 item)
	}

	return _applyNameOverride(categoryToSpiritTypes(k), name);
}

// When a single-type category disagrees with an unambiguous name signal,
// trust the name; an unknown shelf ("mickeys", "island") has only the name to go by.
// "Unambiguous" = exactly one of {rum, whisky, gin} appears in the name (rum-cask-finish whiskies and "gin cask"-finished rums excluded).
function _applyNameOverride(types, name) {
	if (types !== null && types.length !== 1) return types;
	const nm = String(name || "");
	if (!nm) return types;

	const rumFinish = _RUM_FINISH.test(nm);
	const isRumName    = _RUM_NAME.test(nm) && !rumFinish;
	const isWhiskyName = _WHISKY_NAME.test(nm.replace(_NOT_WHISKY, " "));
	const isGinName    = _GIN_NAME.test(nm) && !_GIN_AS_FINISH.test(nm);

	const signals = (isRumName ? 1 : 0) + (isWhiskyName ? 1 : 0) + (isGinName ? 1 : 0);
	if (signals !== 1) return types;

	if (isRumName)    return ["rum"];
	if (isWhiskyName) return ["whisky"];
	if (isGinName)    return ["gin"];
	return types;
}
