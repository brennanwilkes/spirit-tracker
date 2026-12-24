"use strict";

// Precision-first name filter for new adapters whose source category mixes in non-whisky/rum/gin products.
// Returns true only on an explicit non-spirit signal; an unrecognised name is kept (owner: better a stray
// non-spirit than a missed whisky). HARD words drop outright (liqueurs, creams, RTDs, mixers). SOFT words
// (vodka, tequila, cognac ... and their brands) are overridden by cask / finish / barrel / whisky words, so
// "Glenlivet Cognac Cask" and "Okanagan Laird Tequila BRL" survive. Rum names that merely say Anejo/Blanco are
// not matched at all.

const HARD = /(?<!highland |ice )\bcream\b(?! of)|\bvermouth\b|\bamaro\b|\bcardamaro\b|\bcocktails?\b(?! gin\b)|\bginger ale\b|\bsmash\b|\bseltzer\b|\bcoolers?\b|\bpre-?mix(?:ed)?\b|\b[34]\d\d\s*ml\s+cans?\b|kahlua|jagermeister|baileys|\byearbook\b|\b(?:zero|non)[- ]alcohol/i;
const LIQUEUR = /\bliqueurs?\b|\bliqour\b/i;
const SOFT = /\bumeshu\b|\bjunmai\b|\b(?:dai)?ginjo\b|\bshochu\b|\bmarsala\b|\bpassito\b|\breposado\b|\bespadin\b|\bbenedictine\b|\bcocchi\b|\bcarpano\b|\bmartini (?:rosso|bianco)\b|\bst\.? remy\b|fundador|\bplum wine\b|\bvodka\b|\btequila\b|\bmezcal\b|\bcognac\b|\bbrandy\b|\barmagnac\b|\bcalvados\b|\bgrappa\b|\bsoju\b|\bbaijiu\b|(?<!peats )(?<!peat's )\bsake\b|\bchardonnay\b|\bcabernet\b|\bmerlot\b|\bsauvignon\b|absolut|ciroc|grey goose|belvedere|smirnoff|svedka|tito'?s|casamigos|cazadores|espolon|don julio|jose cuervo|patron|herradura|hornitos|el jimador|hennessy|remy martin|martell|courvoisier|aperol|campari|disaronno|cointreau|grand marnier/i;
const SAFE = /\bcask|\bcasks\b|\bfinish|\bbarrel|\bbrl\b|\bca$|\bglen|\bcas$|\bwhisk|\bbourbon|\bscotch|\brum\b|\bgin\b|\bsingle malt|\bmalt\b|\brye\b|rock island|smokehead/i;

function isNonSpiritName(name) {
	const n = String(name).replace(/[`’]/g, "'");
	if (HARD.test(n)) return true;
	if (LIQUEUR.test(n)) return !/\bcask|\bfinish/i.test(n);
	return SOFT.test(n) && !SAFE.test(n);
}

module.exports = { isNonSpiritName };
