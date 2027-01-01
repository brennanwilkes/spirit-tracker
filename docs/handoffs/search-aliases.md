# Search aliases: more bottlers, plus distilleries

Written 2026-12-22, measured again 2026-12-23. **Status: BUILT 2026-12-23** (all four steps; house brands included, by the
owner's answer). The public API's query side was built 2027-01-01, see "Public API" below. Full research, collision rules and owner rulings are in `docs/gm-search-aliasing.md`. Code: `viz/app/search_aliases.js` and `viz/app/sku.js`.

## What is missing

Measured on the 2026-12-23 catalog: 9,272 products, 7,938 in stock. The bottler lists come from name patterns, so treat the counts as close, not exact.

**Distilleries.** Searching for a distillery should also find its other labels:

| Search | Should also find | Not found today |
|---|---|--:|
| Highland Park | Anything named Orkney | 41 of 44 |
| Tobermory | Ledaig | 29 of 33 |
| Springbank | Longrow, Hazelburn, Kilkerran | 15 of 22 |
| Loch Lomond | Inchmoan, Inchmurrin, Croftengea | 15 of 19 |
| Knockdhu | anCnoc | 8 of 10 |
| Balvenie | Burnside | 6 of 9 |
| Laphroaig | Williamson | 4 of 10 |
| Bruichladdich | Port Charlotte, Octomore | 4 of 32 |

The research doc has the full list, including names that must not be tagged, such as Secret Speyside.

**Bottlers.** Many bottles never name their bottler, so a search can't find them as a set:

| Bottler | Products | Best search today finds | Cause |
|---|--:|--:|---|
| Hunter Laing | 173 | 41% | Only the range is named: Old Malt Cask, First Editions, Hepburn's Choice |
| Douglas Laing | 135 | 56% | Same: Old Particular, XOP, Provenance |
| That Boutique-y Whisky Co. | 92 | 74% | Three spellings. `boutiquey` finds 1% |
| Berry Bros & Rudd | 45 | 60% | `Berrys` or `Berry Bros. & Rudd` |
| Single Cask Nation | 45 | 89% | `SCN` or the full name |
| Single Malts of Scotland | 33 | 64% | `SMOS` or the full name |

**Spellings:** `glengarioch` misses 33 of 37 (`glen garioch` finds all). `ad rattray` finds 29%, `cadenheads` 9% and `signatory vintage` 53%.

## Rules already decided

- Distillery aliases are **one-way**: `springbank` finds Longrow, but `longrow` does not find every Springbank.
- `springbank 10` also returning Longrow 10 is fine. Prefer a broader match.
- Distillery aliases are **for search only** and must never feed linking. Same distillery is not same bottle. (Bottler and rebrand aliases for linking live separately, in
  `viz/app/linker_page/brand_aliases.js`.)

## Order of work

1. **Distillery aliases.** The owner's own example, small, and the rulings exist. This needs a new one-way kind of entry: it adds the parent's name to the product's search text and
   leaves the query alone. `SEARCH_ALIASES` only has two-way entries today.
2. **General spelling fixes:** join single letters (`a d rattray`), join `boutique-y`, treat `cadenheads` like `cadenhead`, and match `Glen Garioch` with `Glengarioch`. These help
   every search and need no table. `cadenhead's` already works.
3. **Simple bottler spellings:** Boutique-y, Berry Bros, Single Malts of Scotland, Single Cask Nation.
4. **Hunter Laing and Douglas Laing range names.** The biggest gain and the most care: `Provenance` must not catch Bruichladdich's Micro-Provenance.

## Testing

- Extend `tools/check_search_aliases.mjs` with expected results for each alias, including bottles that must not appear. Run it after every edit. All 19 checks pass on the 2026-12-23
  catalog.
- Check the search, store and shortlist pages, which share one matcher.
- Compare typing speed on a phone-sized screen before and after. One search takes about 5 ms on the owner's computer today.

**Public API** (built 2027-01-01; the Claude connector's search and `match_bottles` use the same code):

- **Distillery aliases reach it by themselves.** The site build adds alias words to the API's search files (`tools/build_public_api.mjs:342`).
- **Bottler spellings travel with the data.** The site build writes the query rules (`PUBLISHED_QUERY_RULES` in `viz/app/search_aliases.js`) into each `lookup/` file and the `market.bin` header
  as `queryRules`, and `queryWords` in `spirit-tracker-api/src/public_api.ts` applies them. An alias edit needs no change in the API repo. The steps around the rules (accents, possessives,
  joined initials) are still written twice; `scripts/check_public_api.mjs` there fails if they stop agreeing with `searchTokens`.
- **First release order:** the site must be deployed with `queryRules` before the API workers are. The other way round, every search with `q` answers 503 until the site catches up.

## Question for the owner

Should a search for Douglas Laing include its house brands (Big Peat, Timorous Beastie, Scallywag, Rock Island), and Elixir's include Port Askaig and Black Tot? **Default if there is no
answer: yes,** following the "prefer broader" rule. It only affects step 4.
