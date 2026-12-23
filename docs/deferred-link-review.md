# Deferred link review (store onboarding, 2026-12)

`docs/deferred-link-pairs-2026-12.jsonl` holds the 3,684 candidate pairs from the onboarding link audit
(§5 of `STORE_ONBOARDING_PLAN.md`) that were deliberately left UNDECIDED at launch: no link, no ignore.
They show nothing wrong in the UI (the listings are just unmatched), so they can be revisited any time.

One row per pair: `a`, `b` (catalog skus), `kind`, `why` (judge's reason), `nameA/storeA/nameB/storeB`
(names at 2026-12-19; re-read the live index before judging).

| kind | count | what it means | how to settle |
|------|------:|---------------|---------------|
| `undecidable` | 666 | One side is a generic title (bare "BENROMACH", "Black Arts", G&M Connoisseurs Choice without cask) vs a specific release | Needs the store's product page (size, year, cask) or a store fix of the title; often stays undecidable |
| `review` | 464 | Low-confidence calls; ignores resting only on a price rung (a wrong ignore is permanent); links that would join a pair already ignored ("transitive conflict"); 12 links pulled on hand check | Re-judge with evidence beyond price; a transitive conflict means the existing group or ignore is wrong first |
| `mixed-group` | 93 | The reviewer saw an existing group holding two products (Crown Royal + Northern Harvest, Midleton VR years, 750 + 50 ml) | See below |
| `low-score` | 2,461 | Best generator score was < 0.3 when the waves were cut (owner-approved rule: these bands are ~99% different products), so never judged | Lowest priority; judge only in a whole-catalog pass |

Re-judging: feed the pairs back through `audit_undecided_pairs.js --union` (keys `a`/`b`) and the normal
wave pipeline (`docs/audit-runbook.md`). Judged decisions supersede rows here; delete the file when empty.

## Post-launch review (2026-12-22)

409 whole groups (conflicting age / size / batch / price, or a CI link since 12-19) and 2,690 pairs judged: 33 links
added, 7 removed, 2,250 ignores added, 2 removed, 12 collision splits, 45 hides. The pairs were the open rows of this file, the
same-name pairs, and the brand pass over 667 unique in-stock launch listings (~410 of those had no match worth judging).
The low-score band gave 0 links in 1,664 pairs: do not judge it again. The table above is the launch-time count; the
jsonl now holds only what is still open and visible: 378 rows (201 undecidable, 149 low-score, 15 review, 13 mixed-group);
~116 of them were not judged under those exact skus this time.
- Judge ignores that rest on price, a bare title or an undisclosed distillery were dropped, not applied.
- Haiku over-flags whole groups as mixed (72/133 and 87/155 in two batches): read every flag before fixing.
- Left as is (owner: not fussed): Glasgow 1770 500 vs 700 mL, Ardbeg Traigh Bhan Batch 5 vs 6, Kilchoman Machir Bay CS
  2021 vs 2025, E.T. 51 3x100 mL packs (visible). Codes that carry several yearly releases (Shenk's, Bomberger's,
  Macallan 18 / 25, Midleton VR) stay one group.

## Mixed groups (2026-12-20 pass)

Fixed on the stage by cutting the audit-made link that joined two products: Glenborrodale generic vs Batch 6,
Bumbu 1 L vs 750 ml, Basil Hayden 10 Rye vs the bourbon 10, Taber Corn Single Barrel vs regular; the split-off Wow
Northern Harvest (`c:upc:087000007253:northernharvest`) was linked to its group. Most remaining rows are NOT link
errors: a store files two products under one code (Sierra Springs re-using codes for Kavalan / JD / Elijah Craig,
Malts & Grains `865948` Burning Mast + Kirk and Sweeney, Alberta codes shared across Indri / Midwinter Night's Dram
acts / Midleton VR years, Tudor's Classic Laddie on the Islay Barley 2013 code `455637`). Those need a collision split
(`data/sku_collisions.json`), not an unlink.

Known store-side problems seen in the same pass (not linking): Canadian Liquor Store lists `(Case of 6)` rows on
the single bottle's code (~50; its `case sale only product` tag filter misses them); store price typos hidden at
launch (Liquor Ex Outlet Longmorn 28 $60.70, Suntory AO $0.45, Glenrothes 1986 $99.35; Horseman Jameson 1.75 L
$8,100.00): un-hide when the store fixes them.

## Planned: whole-catalog undecided review (owner 2026-12-20, after the weekly reset ~2026-12-26)

One big pass over every undecided pair: this file AND earlier runs' leftovers (`audit/oracle-2026-10-14/`
review/undecided residue, `audit/recent-2026-11-10/` and `audit/recent-2026-12-18/` review piles). Start by
unioning them into one `audit_undecided_pairs.js --union` input, deduped against the live links and ignores.

## Launch-day CI pre-check (2026-12-20)

`auto_link_classify.mjs --dry-run --since 25` on the stage found 158 above-bar pairs the audit had left open (8,279
anchors, 67 s). Judged inline: 13 wrong ones became ignores (`audit/onboarding/s5/launch/ci_precheck.json`: vague
"Auchentoshan Single" vs 12 / American Oak, Rampur Virasat / Double Cask vs generic, Kaiyo Mizunara vs Cask Strength,
JW Red 3L vs 750, Glenallachie 2014 / Benromach Triple Distilled / Relicario Peated vs generic). The other 145 are left for CI to
link on the first big run; re-check these vague ones afterwards: Strathcona "Spirits Gin" vs Badland Seaberry, EH Taylor
"Single Barrel Small Batch" listings vs Small Batch, Rumson's "Rum" vs Gold, Forty Creek sizeless vs 1.14L, G&M
"Glenrothes" vs Discovery 11.

## Unique-listing pass (2026-12-20)

The 1,129 deferred pairs touching an in-stock new-store listing that no other store carries were judged
(`audit/onboarding/s5/waves/uq/`, local): 17 links, 601 ignores, 6 ignores removed (Legacy AB Blanton's +
Buffalo Trace bundles, linked per the Bundles rule), 41 hides (Malibu, akvavit, Bacardi Mojito RTD, Kings County
moonshine, Glenmorangie Taster Pack), 16 wrong code splits removed (store title was wrong, code and price matched).
Left for the whole-catalog review:
- 9 links a judge proposed that contradict older ignores: Glenlivet 12 "Double Oak" (750 / 1.14L / 1.75L) vs core
  Glenlivet 12, Glenfiddich 14 Bourbon Barrel, Glenfiddich 23 Grand Cru, The Botanist "Islay Gin", Rebel Yell
  "800mL", Mount Gay "Amber Sleeve" vs Eclipse, "HIBIKI HARMONAY". Re-judge the old ignores.
- Ignores were withheld for any pair touching a generic title (plain "Connoisseurs Choice", "GLENALLACHIE SINGLE
  MALT", "BENROMACH", "MACALONEYS SPEYSIDE", "Appleton Estate"): those stay undecidable.
- Live conflict found: `u:806cd9be` vs `847238` is ignored but the two are joined through auto-links via `143551`.
