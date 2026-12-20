# Recent-SKU audit, 2026-11-10 (listings first seen 2026-10-13 → 2026-11-10)

Scope: the 1,171 listings first seen in the last 4 weeks (934 canonical groups). Two questions:
**missed links** (same bottle left ungrouped) and **bad links** (different bottles grouped).
Haiku judged; Opus verified every link, every review and a 30-row ignore sample. Working files:
`audit/recent-2026-11-10/` (git-ignored).

## Result

| | Count |
|---|---|
| Links added | 20 (18 Haiku links kept of 26, + 2 converted reviews) |
| Links removed (real unlinks, with ignores) | 2 |
| Ignores added | 1,111 |
| Hides added | 9 (6 Drinks-by-the-Dram sets / advent calendars, 1 old DBTD calendar, 2 Baileys 50ml) |
| Left undecided (`LEFT_UNDECIDED.jsonl`) | 53 |
| Data branch after | 6,393 links (31 group-redundant duplicate CI edges pruned, groups unchanged), 70,304 ignores, 895 hides |

Ignore sample: 30/30 correct. Cost: ~1.7M Haiku tokens (14 agents) ≈ 12–13% of a 5-hour window, ~2% weekly, plus orchestration.

## Method

1. Refreshed the three Release assets; ran every generator (`run_gens.sh`, whole catalog, CPU only).
2. Coverage check → 1,853 undecided pairs at the generators' bars; kept the 1,182 that touch a
   recent group. Prelabel → 3 conflict batches + 8 rest batches → 11 Haiku judges.
3. Bad links: every canonical group touched by a link made since 2026-10-13 (215 groups), shipped
   WHOLE to 2 Haiku agents ("is this group mixed?"). A first pass that showed only the two linked
   SKUs (141 CI links) flagged 7 and missed most of what the group view found; judge groups, not edges.

## Missed links: what CI got wrong

The new links' live GBT scores (`rich-gbt`, the CI scorer):

| Pair | GBT | Why it missed |
|---|---|---|
| Kilchoman Family Collection **Series 1** 18 YO (Keg N Cork) ↔ Kilchoman 18 **Family Collection Ex-Bourbon 50** (M&G) | 0.940 | Owner-spotted. Two stores name a release differently ("Series 1" vs the cask type + ABV); just under the bar |
| Signatory Glen Ord 2009 16yo (KWM) ↔ ARC "GLEN ORD 16YO 2009 SIGNATORY CASK STRENGTH #4" | 0.927 | ARC adds a store-side ordinal ("#4") that reads like a cask number |
| Barrell Vantage ↔ Barrell Craft Vantage 56.77 | 0.931 | one-sided ABV + brand filler ("Craft") |
| Signatory Knockando 2010 15yo ↔ ARC "… CASK STRENGTH #2" | 0.897 | same ARC "#N" ordinal pattern |
| Ardnamurchan Tokaji Cask **Release** 2026 ↔ ARC Tokaji Cask **Finish** 2026 | 0.870 | Release/Finish synonym |
| Two Stacks Cloud Cask **3** 6yo ↔ Cloud Cask **III** | 0.832 | Arabic vs Roman numeral |
| Kaiyo 1er Grand Cru 10 ↔ "Kaiyo 10 Yo 1Er Grand Cru" | 0.829 | word order / casing |
| Planteray Isle of Fiji 40% (Sierra) ↔ Planteray Isle of Fiji | 0.785 | ABV + size on one side only |
| English Harbour 10 YO (Keg N Cork) ↔ English Harbour 10 Antigua | 0.727 | filler ("Antigua") |
| Woodford Sonoma Triple Finish 45.2% ↔ Woodford Reserve Masters Collection Sonoma Triple Finish | 0.704 | series name on one side |
| Ableforth's Rumbullion ↔ That Boutique-y Rum Company Rumbullion | (emb 0.48 only) | bottler alias (Ableforth's = Boutique-y/Atom): a `brand_aliases.js` candidate |
| 1792 Single Barrel 49.3% (Sierra, new sku) ↔ 1792 Single Barrel | (classical 0.93, no GBT row) | same store, re-keyed sku |
| Bridgeland Whisky Pack 3×200 ↔ Bridgeland Holiday 3-pack 200ml | (classical 0.70) | gift-pack rename |
| MoM North British 38 Year ↔ North British 1988 Master of Malt; MoM Glen Garioch 17 ↔ Glen Garioch 2009 MoM | (no generator ≥ bar) | **age on one store, vintage on the other** (1988 + 38 = 2009 + 17 = 2026). Only the classical page pair surfaced them |
| MoM 8 Year Cask Aged Gin; Ginebra San Miguel 350; Camikara Rum Cask 3 "- Vap"; Confluence Detour; Michter's Toasted Barrel Sour Mash | mixed | wording only |

Patterns worth a feature/alias, in order of yield:
1. **Age ↔ vintage arithmetic** (MoM at KWM names the age, Strath names the year). Five MoM pairs
   this round; three were still left undecided (Linkwood 11 ↔ 2014, Invergordon 16 ↔ 2009, Blackwater
   3 ↔ 2021) because the sums land on 2024/2025, not 2026. A `vintage + age ≈ bottling year (±1)`
   agreement feature would separate these from true one-sided-age conflicts.
2. **ARC "#N" store ordinals** after "CASK STRENGTH" (Signatory runs): not cask numbers. Strip them,
   or mark them as weak in the batch/cask conflict logic.
3. **Roman ↔ Arabic numerals** in release names (Cloud Cask III/3, Myths & Legends III).
4. **Release-name synonyms**: Release/Finish/Edition/Series N.
5. **Bottler alias**: Ableforth's ↔ That Boutique-y Rum Company.

## Above-bar pairs CI never emitted (investigate)

Confluence Detour Gin (Vine Arts 857920, first seen 10-30) ↔ 871819 scores **0.966**, and Michter's
Toasted Barrel Finish Sour Mash 149031 ↔ 823551 scores **0.975**: both are above the 0.95 bar and
inside CI's `--since 25` window, yet `auto_link_classify` never linked them. Candidates: removed
listings dropped from the anchor set (both Michter's sides are removed), the candidate-blocking
step missing the partner ("Detour" may not count as a distinctive token), or a skip on mixed /
ignored groups. Re-run `node tools/auto_link_classify.mjs --dry-run --since 25` with debug on these two.

## Bad links found

Group review (215 groups): 31 flagged → 2 real unlinks, 4 collisions, rest benign.

| Bad link | Fix |
|---|---|
| Edradour 12 Cask Strength **Batch 8** (153032) ↔ 335169 ("No 5" at ARC, "Batch #6" at Strath), CI 0.965, 2026-10-15 | unlinked + ignore. 335169 itself carries batch 5 AND 6 (shared AB code): **collision split needed** |
| SMOS Caol Ila 12 **single Cask 301292** (CLB) ↔ SMOS Reserve **Parcel No.10**, agent-audit 2026-10-14 | unlinked + ignore |

Not links, but the same symptom (a different bottle sitting on a group's sku, so there is no link to remove):

| sku | Problem | Fix |
|---|---|---|
| 261027 | Legacy "ARDBEG ANTHOLOGY 13 ED#1" (Harpy's Tale) on the Anthology 15 Beithir's Tale code | url-scoped collision split |
| 102276 | Craft Cellars "Signatory Ardmore 14 Year Old 100 Proof 62" on the Signatory Ardmore 2010 57.1% code | collision split (shared AB Signatory code, the known class) |
| 335169 | Edradour CS batch 5 + batch 6 | collision split |
| Canadian Liquor `(Case of N)` | **51 listings**, all at Canadian Liquor Store, share the single bottle's sku (Glenrothes 25 "Case of 4" $5,516 in the 818287 group; Quintessential "Case of 6" in 861637) | adapter fix: skip or re-key case listings in the Canadian Liquor scraper; same check for BSW "(6/Case)" (Zoya, Yello) |

Benign group flags (no action): Toki 700 ≡ 750, price outliers on removed rows (BSW Tekarra $685,
Co-op Royal Brackla 21 $404, Liquorama Brackla 25 $599), Macallan 18 Sherry Oak 2025/2026 annual
releases, Teeling Small Batch (it IS rum-cask finished), Kavalan Solist naming, Little Book V = "The
Invitation". Watch: Tudor names BCL's Blue Label **Festive** code as plain "Blue Label 750ML".

Process error caught by the owner: the first proposal unlinked two bundles (Springbank 15 + Kilkerran
12 combo; Blanton's + Buffalo Trace duo). Policy (Bundles): a bundle holding an allocated bottle
links to that bottle. Both links stay; the judge prompts now carry the rule.

## Left undecided (53), notable classes

- One-sided batch/barrel: Elijah Craig / Larceny Barrel Proof generic vs batch-named; Wilderness Trail
  private barrels (W&B Barrel 1 / 2 vs unnamed Keg N Cork); Caribou Crossing Personal Barrel #409/#454
  vs generic Single Barrel.
- Generic single-store titles: Tudor "Glenallachie 11 Year" vs 5 different 11yo finishes; BCL
  "FOREST - WHISKY"; Gull/Tudor "Royal Brackla" (no age).
- Year editions: Wiser's 10 / Deluxe NHL 2026 vs undated NHL rows (price rungs differ).
- Size unknown: BCL sizeless "SAILOR JERRY - SPICED" $42.99 sits between the 750 and 1.14L rungs.
- Possible renames: Ampersand Gin / Barrel Aged vs "Exceptional Gin"; Planteray XO 20th vs "PX XO 20th".
- Mixed groups: Dram in a Can (100 ml single vs 24-pack), Signatory Ben Nevis 10/11 (Tartan Army split
  again), Edradour 10 group holding Signatory bottlings.

## Follow-ups

1. Collision splits: 335169, 261027 (url-scoped), 102276.
2. Canadian Liquor (and BSW) case listings: adapter fix.
3. **Hide sweep**: many Drinks-by-the-Dram sets and advent calendars are still visible (the ignore sample
   alone showed 6 more). `audit_search.mjs --grep "advent|dram collection|tasting set|drinks by the dram"`.
4. Debug the two above-bar pairs CI skipped.
5. Features for the next retrain: age ↔ vintage agreement, ARC "#N" ordinal, Roman numerals, release synonyms.
