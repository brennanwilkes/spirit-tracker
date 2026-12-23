# Linker ML — Learned Classifier + Attention Embedder

This folder augments the deterministic SKU matcher with a **learned blend** over its
existing factors **plus a fine-tuned attention embedding**, to drive up AUC+ / precision-
recall on the labeled set. **It augments the current scorer — it does not replace it**
(the full deterministic score is one of the blend's features). Dev/analysis tooling only:
nothing here runs in `run_daily.sh`. Sibling of `tools/linker_eval/` (the eval harness);
read that folder's `CLAUDE.md` + `TECHNICAL_REPORT.md` for the deterministic scorer.

## Why this exists

The deterministic scorer (`viz/app/linker_page/suggestions.js::scorePairWithVocab`) is
bag-of-tokens: names that share no tokens are unreachable at any constant setting
(`TBWC` ↔ `That Boutique-y Whisky Company`, `Compass Box Artist` ↔ `Great King Street
Artist's Blend`, `LINDORES MCDXCIV` ↔ `Lindores 1494`). Those equivalences live only in
our labels, so the fix is a transformer encoder **fine-tuned contrastively on
`data/sku_links.json`**. See `../linker_eval/CLASSIFIER_PLAN.md` for the original roadmap.

## ★ 2026-10-24 — new-listing error analysis + group TITLE features (SHIPPED 2026-10-24: main `eb22ba491f`, data `6ba34ad333`; model `out/ship-2026-10-24/`)

Final campaign retrain = `out/campaign/round-5` (labels 6,311 links / 69,189 ignores). Tooling (no tokens), all in
`audit/oracle-2026-10-14/scripts/`: `new_view_misses.mjs` (new-view OOF misses, counterfactual attribution, pattern miss
RATES vs base, per-new-store rates), `exp_feats.mjs` + `exp_run.sh <round> <arm dir> <keys|all|none>` (feature A/B on the
round's pinned pairs and view vectors, ~1–2 min per arm), `exp_classical.sh` (re-featurize a round with changed scorer code).
- **`features.jsonl` of a round interleaves the honest views: even row = cut, odd row = new**; `oof_scores.jsonl` is row-aligned.
- **Pair-level recall understates CI.** CI links a new listing when ANY group member clears the bar. Round-5 OOF new view:
  pair@0.95 63.0% vs **listing@0.95 69.9%**. Report both.
- **Run arms one at a time.** `oof_misses.py` / `export_gbt.py` use every core; six in parallel ran at load 70 for 80 min.
- Misses cluster where age / ABV / year appears on one side only (61–78% missed vs ~29% base), low embedCos (67%), price gaps,
  and new listings from Sierra Springs / Liberty / Gull / Tudor (lowercase, typos, truncation). A Sonnet read of 150 misses:
  15% of the lowest were WRONG LABELS (9 unlinked); real causes: extra descriptive words 54, truncation 13, typos 11, bottler
  abbreviations 10, rebrands 10, store filler 9, vintage+age 7.
- **Gap found: no group feature looked at the group's TITLES.** Prototype `x*` features (exp_feats.mjs): token coverage of
  A's core tokens by B-group's token union and vice versa (`xTokCovAB/BA`), best member-pair Jaccard (`xBestJacc`),
  share of each group's titles with no age / ABV (`xAgeOmitA/B`, `xAbvOmitA/B`), plus age/year agreement, vintage+age
  arithmetic, edit-distance-1 typos and removed same-store relists (these last four ≈ noise).
  Round-5 A/B (OOF new view): rec@99 54.6 → **64.1**, listing@bar 69.9 → **71.8**, FP@bar 109 → **92**; frozen new
  rec@99 43.4 → 58.2, false links 33 → 27. Gain = token coverage + best-Jaccard; omission shares cut FP.
  Frozen rec@99 swings 3–7 pts between near-identical arms (a few top negatives set it): judge by OOF + listing@bar + FP.
- Classical fixes (owner 2026-10-24, IN CODE, uncommitted): `brand_aliases.js` rebrand/bottler synths (Plantation/Planteray,
  SV/Signatory, Càrn Mòr/Strictly Limited, SoFL, JW, BiB/Bonded) and filler stop words in `similarity.js` (pet, plastic,
  customer, limit, cls, aglc, BCL "700M"). They fix the targeted misses but are net-neutral overall. They change `logDet`,
  so ship them WITH a GBT retrained on them, not alone.
- **Ported (7 keys: `xTokCovAB/BA`, `xBestJacc`, `xAgeOmitA/B`, `xAbvOmitA/B`).** The formulas live ONCE in
  `group_features.js` (`groupTitleProfile` / `groupTitleFeatures`); `featurize.mjs::groupPairFeatures` imports them (catalog
  members only, like the live index, which caches one profile per group). Uncapped (the prototype's 40-member cap was
  order-dependent and never bit). Parity: trainer = `exp_feats.mjs` on all 189,730 round-5 rows, live = trainer on all 83,628
  cross-group rows. Subset arm (round-5 + aliases): OOF new rec@99 63.3 / listing@bar 71.7 / FP 94 vs all-13 64.8 / 72.1 / 89.
- **Ship retrain** (`audit/oracle-2026-10-14/scripts/ship_retrain.sh <dir>`: round-close chain on the FIXED shipped encoder
  + `gbt_views_frozen.json` twin + refit-on-all `gbt_model.json` + OOF + LR fallback; ~6 min). `out/ship-2026-10-24/`, 49
  keys, labels 6,311 / 69,189. Twin vs the round-5 final model on this build's frozen rows: NEW rec@99 42.5 → **52.0**,
  rec@bar 66.2 → 69.8, false links 32 → 28; CUT rec@99 84.2 → 87.6, false links 14 → 11. OOF new rec@99 64.5, listing@bar
  71.6, FP 90. Keep the twin for the next comparison (never compare against the refit ship model on frozen rows).
- **Live check:** whole-catalog `--dry-run` proposes 9 links (shipped model: 1); with CI's `--since 25`, 3 (shipped: 0).
  Weak class: a plain-titled listing (BCL "EAU CLAIRE - SINGLE MALT WHISKY") pulled toward each numbered batch group; the
  shipped model has it too. Judgements in `audit/ship-2026-10-24/proposal-draft.json`.
- **CI gap (unfixed):** `auto_link_classify.mjs` checks ignores on the canonical map loaded at start, so two links emitted
  in ONE run can merge groups that carry an ignore between them (Eau Claire batch 6 and batch 8 via the plain BCL listing).
  Across runs it is safe (canonicals rebuilt). Fix = union emitted links into a run-local DSU before the ignore check.
- Next lever after the ship: re-fine-tune the encoder on honest-view texts (low embedCos misses 67%).

## ★ 2026-10-09 — label leak in the encoder text; train and measure on HONEST VIEWS (SHIPPED)

**Every metric in this file before this section is inflated.** `skuToTextEnriched` resolves size/abv/year over a
sku's whole linked group, so both sides of every labelled positive carried identical attribute tokens. The live
ranker never sees that: it only scores pairs from different groups, and a freshly scraped listing has no group.
The GBT learned "asymmetric enrichment ⇒ different" — Liquorama `813831` "BUNNAHABHAIN 18 YR" (no ABV) scored 0.40
against the Bunnahabhain 18 group, whose text carries `abv 46` (cos 0.69; without the token, 0.98).

`honest_views.mjs` re-featurizes each pair twice with per-pair encoder texts (`LINKER_EMB_JSONL=1 encode.py`; ~200k
texts, ~3 min): **cut** (only the scored edge removed — an existing listing meeting another group) and **new**
(every edge of `a` removed — the auto-link CI case). `run_ship.sh` and `audit_campaign.js` retrain on them
(`features.jsonl` = views, `features_leaky.jsonl` kept); campaign eval reports each view. Frozen split, 10-09 labels:

| view | model | AUC+ | rec@99 | prec@0.95 | rec@0.95 | false links |
|---|---|---|---|---|---|---|
| cut | prod 09-24 | 0.9901 | 71.8% | 99.44% | 68.4% | 7 |
| cut | **views** | **0.9968** | **84.9%** | 99.16% | **84.3%** | 13 |
| new | prod 09-24 | 0.9590 | 24.7% | 96.31% | 33.1% | 23 |
| new | **views** | **0.9875** | **45.2%** | **97.52%** | **65.0%** | 30 |
| leaky (old headline) | prod / views | 0.9995 / 0.9983 | 95.0% / 91.4% | | | |

At 0.97 the views model beats prod at 0.95 on both views at once. Live check (`auto_link_classify --dry-run` over the
whole catalog, `LINKER_GBT_MODEL` override): 31 proposals, **31 correct** (two "3L" pairs looked wrong; Elbow's
size-less titles are 3000 ml per their urls and prices). Bar kept at 0.95. Shipped as `viz/data/gbt_model.json`;
the encoder checkpoint is unchanged (no `MODEL_VERSION` bump).

Measured on the way (A/B, pinned pairs, shipped checkpoint, leaky view — read relatively):
- `grpPriceRatio` = ratio of group MEDIAN listing prices (was MIN: one $200 BSW listing made a $239.99 newcomer look
  20% off). Clear win; live in `group_features.js` (needs `listingPrices` on aggregates — `catalog.js` and
  `featurize.buildEnv` both carry it; a missing array throws).
- Age wording normalised in encoder text (`18 yr`/`18yo`/`18 y o` → `18 year old`, slug tokens too): neutral-positive.
- Dropping standard ABV (40/43/46) from encoder text: −0.6–1 pt rec@99 with the fixed checkpoint (encoder relies on
  the token); own-title-only ABV: −3.4 pts. A second, ABV-stripped cosine feature helped the leaky view only. Not
  shipped. Untested: re-fine-tuning the ENCODER on per-pair texts — the encoder's own training pairs carry the same
  leak (`train_embed.py` reads `sku_texts.jsonl`), so that is the next lever.

## Campaign retrains (never shipped) — `docs/audit-campaign.md`

`tools/audit_campaign.js init` / `round-close N` run build_dataset → dump_features → export_gbt →
oof_misses into `out/campaign/round-N/` and never touch `out/*.json`, the checkpoint, `MODEL_VERSION`
or a Release. The hooks, all inert when unset (defaults byte-identical):
- `LINKER_OUT_DIR` (featurize.mjs `OUT_DIR`, so every .mjs tool; oof_misses.py) redirects artifacts.
- `LINKER_FROZEN_SPLIT=<audit/campaign/frozen_split.json>` makes dump_features mark a pair `frozen`
  when either sku is in the pinned set; export_gbt.py then trains ONE model on everything not frozen
  and not noTrain (no FNV report), oof_misses.py never trains on frozen rows, and
  `eval_frozen.mjs` (live `gbt.js` inference, per-distinct-threshold metrics) is the only scorer.
- `LINKER_GBT_MODEL` / `LINKER_EMBEDDINGS` make `scripts/audit_new_listings.js` (and the embedding
  pool channel in `audit_search_core.mjs`) score with a candidate model; an unreadable override throws.
- **Never compare a campaign model against the SHIPPED `viz/data/gbt_model.json` on the frozen split**: `run_ship.sh` refits on
  ALL rows incl. frozen ones, so its frozen metrics are leaky (2026-10-21: new rec@99 64% vs ~51–54% honest). Compare against
  the frozen-excluded twin (`out/retrain-2026-10-09/gbt_views_frozen.json`), and keep such a twin for every future ship.
- The GBT is retrained on FIXED embeddings (the CI-encoded `embeddings-latest`, shipped checkpoint);
  the encoder is not fine-tuned per round (nondeterministic, see below).

## 2026-09-29 — encoder-text fixes (IN CODE, NOT SHIPPED; ship with the next retrain)

`featurize.mjs`: (1) `skuToTextEnriched` appends the group's `year N` only to a YEAR-LESS title (1,702
texts had it twice: `kilchoman loch gorm 10 year 2025 year 2025`); (2) `accumulateAggregateName` +
`slugOnlyTokens` strip purchase-limit/preorder boilerplate (`LISTING_BOILERPLATE_RE`, 17 listings).
Motivated by Kilkerran 8 CS `123236` "2025 Release" ↔ year-less `143092`: GBT 0.0004 because embedCos
was 0.417. Pinned A/B, 2 runs per arm, TEST: rec@99 94.5/94.1 → **95.2/95.3**, rec@98 97.6/96.9 →
97.6/96.7, AUC+ and OOF precision/recall at the bar flat, det AUC+ unchanged. **The targeted class did
not improve:** OOF recall of one-sided-year positives (n=331) 85.2/86.1 → 84.9/84.6, ~7 pts below the
rest in both arms.

**DEAD-END — `yearOneSided` blend feature (same day).** 1 when exactly one title has a 19xx/20xx year.
GBT-only A/B, embeddings + pairs pinned (deterministic — byte-identical reruns): TEST rec@99 94.4 →
94.3, OOF prec at the bar 99.542 → 99.520%, one-sided recall 84.3 → 84.0. Reverted. Why: of the 52
one-sided-year positives missed at the bar, almost none are dated-vs-undated annual releases. They are
independent-bottler **vintage vs age statement** (`Signatory Glenallachie 2012 11 Year Old` ↔ `SV
Glenallachie 11 YO` — the year is distillation year, i.e. equivalent to the age) plus bottler
abbreviations (`Str Cask Carn`, `SV`, `OMC`, `SIGNAT`). A binary flag cannot express "2012 + 11
agrees with 11 YO". Any retry needs a vintage+age consistency feature, not a presence flag.

**A/B gotcha — pin the pair set.** `build_dataset.mjs` samples hard negatives by indexing into the
bigram-key list, so changing a few names reshuffles ~half the hard negatives and nearly all random
ones (the PRNG stream diverges). Two arms then score different TEST negatives; `linker_eval.mjs`
has the same issue (its trivial floor moves). For any change that touches names, copy the
baseline's `out/dataset_pairs.jsonl` over the candidate's after `build_dataset` and compute det AUC
from each run's `features.jsonl`, not from `linker_eval`.

## ★ Retrain 2026-09-24 (SHIPPED, `MODEL_VERSION` 2026-09-24): TEST rec@99 **95.2%**, AUC+ 0.9991

First retrain on the fully audited label set (see `docs/audit-full-library-plan.md`), then four fixes,
each measured as an A/B. The re-baseline on the corrected labels came first, as required below.

| TEST | rec@99 | AUC+ | OOF misses / false links at the 0.95 bar |
|---|---|---|---|
| shipped 06-06 encoder, GBT refit on audited labels | 86.8% | 0.9960 | — |
| + retrained encoder | 92.9% | 0.9982 | — |
| + ABV parser fix | 94.9% | 0.9985 | 938 / 31 |
| + url-slug words in the encoder text | 94.8% | 0.9989 | 890 / 33 |
| + training hygiene | 94.8% | 0.9991 | 863 / 34 |
| **+ `prefixTok` (shipped)** | **95.2%** | **0.9991** | **845 / 32** |

What each fix is:
- **ABV parser.** `extractAbv` was fed `normSearchText(name)`, which strips `%` and `.`, so ABV parsed for
  740 of 34,213 listings when 3,429 titles state one. It now takes the RAW title (every call site passes
  it), scans every match ("100% Islay 50%"), and reads a bare one-decimal 40.0–72.9 ("Linkwood 53.0").
  Coverage is 3,799 listings.
- **URL-slug words** (`featurize.mjs::slugOnlyTokens`, encoder text only): up to 6 slug words not in the
  title, ordinals kept (`4th`), a number kept only before `year`/`yr`/`yo` (Kirk & Sweeney
  `…-18-year-old`), other numbers dropped because slugs carry store ids and stale years.
- **Training hygiene** (`build_dataset.mjs`): nameless skus (title is only the sku number) are dropped
  from every pair and from `groups.json`. They taught "no shared token + same price + same size ⇒ link"
  (MALIBU 375ML ↔ Highwood Pure Canadian Rye 375ml at 0.966). A bundle↔bottle positive (one side
  matches `BUNDLE_RE`) is a POLICY link, so it is emitted `noTrain`.
- **`prefixTok`** (`blend.js::extractBlendFeatures`, shared by training and the live ranker): words of
  either title that are a strict prefix of a word in the other (≥3 chars, ≥2 for the shorter title's last
  word). Tudor, Gull, Strath and Liquor Warehouse cut titles near 30 characters ("HIGH WEST RENDE RYE").

**The encoder fine-tune is NOT deterministic.** Two runs on identical inputs gave vectors with mean
cosine 0.969 (min 0.93), and ±130 pairs of OOF churn, even though `train_embed.py` seeds its RNGs
(CPU thread nondeterminism). So a full-chain A/B mixes the change with encoder noise. **Test a GBT or
feature change with the embeddings held fixed** (copy the baseline `embeddings.json` back, re-run
`dump_features`, `export_gbt`, `oof_misses`). Only encoder-text changes need a new fine-tune, and
their deltas are noisy. The shipped checkpoint is the one whose numbers were measured, not a fresh run.

**Miss analysis over the whole labeled set:** `oof_misses.py` (5 group-folds, out-of-fold GBT scores
for every pair) then `report_oof_misses.mjs [bar]` → `out/oof_misses.json` with both sides' titles,
stores, prices and slugs. Remaining misses at the bar, by class: about half score 0.80–0.95 (right, but
under-confident), truncated or abbreviated titles, brand aliases and rebrands (Plantation ↔ Planteray,
"A Dundee" = Glencadam, TBWC, Càrn Mòr "Str Cask Carn"), and a few label errors. The remaining false
links are differences the listing data does not carry (store picks, editions, batch strength). Hard
caps on the conflict features were measured and rejected: the concept conflict fires on 133 true
links above the bar for every 3 false ones, and the store category is misfiled too often. **The owner
prefers improving the model over lowering the 0.95 bar**; a lower bar needs proof on real CI output.

## ⚠ 2026-09-23 — label-key fixes: every metric below was measured on a partly broken dataset

Label files name `id:`-sourced listings in BOTH forms (`id:1049495` and bare `1049495`); every
canonical loader folds them together via `normalizeImplicitSkuKey`, but `env.bySku` is keyed by the
prefixed catalog form. Raw-key checks therefore silently dropped labels. Fixed in four places:

- `build_dataset.mjs` — ignores + noTrain resolved through `catalogKey()`. **Dataset ignores 9,447 →
  14,174** (33% of curated hard negatives had never reached training).
- `linker_eval.mjs` — same fix; "AUC vs ignores" now uses 14,238 ignores.
- `dump_features.mjs` — `canonOf` now unions the FULL link graph on normalized keys (the 2026-06-04
  transitive-chain fix had never been ported here). **Before: 3,817 of 9,444 positives had
  `canonA ≠ canonB`, so one product could straddle the train/val/TEST group split — the "honest
  TEST" numbers in this file were partly leaked.** After: 0 of 11,265.
- `featurize.mjs` `linkAdj` — nodes are catalog keys, so `groupPairFeatures` (training) and
  `skuToTextEnriched` (encoder input, re-encoded by CI every scrape) now see the same groups as the
  live `group_features.js`. 1,161 of 13,779 encoder texts changed (group-resolved sizes appearing).

Measured effect of the encoder-text change alone (shipped GBT + features fixed, only embeddings
varied, in-sample): AUC 0.99412 → 0.99467, rec@99 86.70 → 87.67%, at-bar 9,467 TP/82 FP → 9,584
TP/83 FP. Ships with the next CI re-encode; no retrain required.

**At the next retrain: re-measure every baseline before any A/B** — the dataset gains +4,727 hard
negatives and an honest group split, so old numbers are not comparable. Run `find_mislabels.mjs`
first: the newly-visible ignores include det-high near-identical pairs (e.g. `813003` Tomatin 15
Year ↔ `id:8289129` Tomatin 15 Year Old) that were never trained on before. (Collided skus are no
longer excluded: since 2026-10-01 they are split into `c:` keys before the dataset sees them.)

Found in the 2026-09-23 bug-hunt and fixed the same day:
- **`find_mislabels.mjs` and `size_unlink_audit.mjs`** still did the raw `bySku.has` presence check.
  They skipped 1,539 links and 4,827 ignores; both now resolve through the normalized key.

## Latest retrain (2026-06-04, ~2× labels): honest TEST AUC+ 0.984, **rec@99 80.7%**, rec@95 95.5%

The headline jumped from the prior ~69% almost entirely from ONE bug fix (below), not new features.
What changed + the dead-ends (don't re-try):

- **★ THE BIG ONE — transitive-grouping bug fixed** (`build_dataset.mjs` AND `tools/linker_eval.mjs`).
  Both only unioned a link edge when BOTH endpoints were in the current catalog (`bySku.has(f)&&
  bySku.has(t)`). A DELISTED intermediate SKU (absent from the index) then broke a transitive chain
  `A→[absent B]→C`, splitting one product into fragments — which were mined as HARD NEGATIVES, feeding
  REAL MATCHES to the model as negatives and corrupting both training and the metric. Fix: union the
  FULL link graph regardless of catalog presence, on NORMALIZED keys (`normalizeImplicitSkuKey`,
  matching `src/utils/sku_map.js`), then emit pairs only among present SKUs. Also raised the silent
  `POS_PER_GROUP` cap 20→500. Effect: **positives 5,648→9,418 (+67%)**, TEST rec@99 **69.6→80.7%**,
  deterministic AUC+ **0.82→0.92**. Lesson: any DSU over the links MUST not gate edges on catalog
  presence. (Other DSU-building tools — `tools/rarity_report.js`, `build_email_event_pack.js` via
  `sku_canonical.js` — go through the shared module and are likely fine, but worth auditing.)
- **noTrain EXCLUDED from every split** (was forced into TEST → falsely depressed rec@99 ~49→63);
  embedder noTrain LEAK fixed; **hidden SKUs excluded** in `buildEnv`. See §"Train/val/TEST honesty".
- **Permutation importance**: `embedCos` dominates (+0.21 AUC+ drop; ~18× the next). `grpPriceRatio`,
  `grpCountB`, `logDet`, `grpStoreOverlap` are the only other non-trivial ones. Most det sub-factors +
  many `grp*` ≈0 for AUC+ — BUT size/abv/edition/concept are precision-tail GUARDS (barely move AUC+,
  block specific rec@99 FPs) so DON'T prune on this table alone. Future lift = embedding + labels.
- **DEAD-END — char-trigram cosine** (`blend.js`, now removed): helped on the BUGGY data (+6.2 rec@99)
  by rescuing spelling-variant pairs the fragmentation mislabeled. After the grouping fix those pairs
  are proper positives and the embedding handles them → char-tri REGRESSED TEST (80.7→79.5) and was
  removed. **Re-test idea:** may still help SKUs with NO embedding vector (freshly scraped). The code
  is in git history if revisited.
- **DEAD-END — co-occurrence necessity** and **learned alias-PMI**
  (scripts deleted): both confirmed-negative AGAIN on corrected data (GBT TEST rec@99 79.2 /
  77.2 vs 80.7 baseline). Necessity self-corrects nicely (`cadenhead` 0.79 vs `gordon` 0.35 — G&M is
  fragmented by surface forms `g&m`→`g m`→dropped) but is redundant with embeddings+`crossEntityConflicts`.
  Alias-PMI mostly rediscovers possessive/misspelling variants; true abbreviation aliases are too
  sparse (<4 co-occ) to learn → embedding's job. Don't re-add either without a fundamentally new angle.
- **Embedding-enrichment ablation** (script deleted): enriched text beats bare name on net
  (+0.01 cosine, 85 better/33 worse); the 33 hurt cases are enrichment ASYMMETRY (one side's group
  resolved an attr the other didn't). Deferred refinement, not a quick patch.

Analysis helpers kept: `report_offenders.mjs` (noTrain/hidden-excluded worst FP/FN), `perm_importance.py`,
`miss_attribution.mjs`, `other_pattern.mjs`, `size_unlink_audit.mjs`, `trend_fn.mjs`, `find_mislabels.mjs`.
`run_ship.sh` runs the full retrain chain. `export_gbt.py` honors `FEATURES_PATH`/`GBT_OUT`; `train_embed.py`
takes `--texts`/`--tag`. (The one-off experiment scripts — co-occurrence, alias-PMI, char-tri ablations,
cross-encoder, the multi-run orchestrators — were deleted after their dead-end verdicts below; recover from
git history if ever revisited.) **Lesson the hard way: after a dataset/grouping change, RE-RUN every feature
A/B — char-tri's verdict flipped from +6.2 to −1.2 once the bug was fixed.**

## 2026-06-05 (b) — `containGated` SHIPPED + `charTriCosLowTok` was never actually committed

- **`charTriCosLowTok` is NOT in `blend.js`** (HEAD): the prior session's "SHIPPED" note (above)
  was aspirational — the feature only ever lived in the working-tree `blend_weights.js`, never in
  `FEATURE_KEYS`. So the documented 84.5% baseline (which needed it) is not reproducible from HEAD.
  The honest HEAD baseline (fresh rebuild on current labels + current `embeddings.json`) is
  **TEST AUC+ 0.9832 / rec@99 80.1%**. ALWAYS rebuild a baseline before an A/B; don't trust the
  last documented number across a charTri/embedding/label change.
- **`containGated` SHIPPED** (`blend.js`, 41 features) — the GATED distinctive-token containment.
  RAW `shorterDistinctiveContain` regressed rec@99 (same-distillery/diff-expression negatives
  share the distillery token + have high containment → crowd the 99% line). Multiplying it by a
  NO-CONFLICT gate (`edMult>=0.9 && abvMult>=0.9 && sizePen>=0.9 && ageRel!==-1`) zeroes it on
  exactly those negatives. **TEST rec@99 80.1→81.2, rec@98 +0.4, AUC+ flat, det AUC+ untouched.**
  Lesson: a RECALL feature that over-fires on the precision tail can be rescued by gating it on
  the existing hard-rule conflict signals. blend_weights.js regenerated (also dropped the stale
  charTri key). gbt_model.json copied to `.worktrees/data/viz/data/`.
- **Rapid-linker worklist now sorts by INFORMATIVENESS, not match strength** (`linker_rapid_page.js`).
  `refinedScore` returns `informativeness(score01, hasConflict)`: ×CONFLICT_BOOST for high-score
  pairs with a conflicting attr (boundary hard-negatives = highest-value labels), a gaussian
  uncertainty bump at the decision boundary, ×TRIVIAL_DAMP for near-certain non-conflicting
  (obvious) matches. Tunable constants at the top of that block. Live-UX only (no offline A/B).

## 2026-06-05 follow-up (label cleanup + targeted char-tri SHIPPED + cross-encoder rejected)

Shipped state now: TEST **AUC+ 0.985, rec@99 ~84–85%** (within embedder run-to-run noise of the
2026-06-04 build), on cleaned labels.

- **Mislabel cleanup (data branch `sku_links.json`):** ~50 human-reviewed edits via `find_mislabels.mjs`
  (scores every `ignore`/`link` with the shipped GBT → strong disagreements). Removed bad cross-product
  links (incl. several **transitive bad-merges** — cut the bridging edge, keep correct sub-groups, e.g.
  Kraken Gold↔Black, Silkie Dark↔Midnight, Glenmorangie Lasanta 12↔15, Paranubes Rum↔Añejo). Pattern:
  many "FP" ignores were really unlinked matches; precision tail is gated by LABELS, not the model.
- **Gift-pack noTrain:** all link edges where a name matches `/gift|pack|calendar|tasting|glasses|advent|sampler/i`
  are flagged `noTrain` (format wrappers held out of training).
- **`charTriCosLowTok` SHIPPED** (`blend.js`) — supersedes the "char-tri removed" note in the 2026-06-04
  section. The GLOBAL char-tri regressed; the **targeted floor** (char-trigram cosine ONLY when
  `sharedTok<=1`) is a clean marginal keep (+0.3 rec@99 isolated, AUC+ flat, det AUC+ unchanged) that
  recovers spelling/spacing variants without polluting the well-tokenized tail. 41 features now.
- **Embedding coverage is already 100%** — `train_embed` encodes ALL current `sku_texts.jsonl` SKUs, so a
  fresh build has no `embedCos==0` gap. (Stale `embedCos==0` misses only appear when scoring against an
  OLDER embeddings file than the catalog.)
- **DEAD-END (done correctly) — cross-encoder re-ranker** (scripts deleted). A 5-fold OUT-OF-FOLD
  cross-encoder (every pair scored by a model that never saw its canonical group — the honest
  version; an earlier in-fold attempt leaked to 79.8%) scored 81.6% rec@99 vs 84.5% shipped. It **shifts
  the curve, not lifts it**: −2.9 rec@99 for +2.9 rec@98 / +1.1 rec@95, AUC+ flat. Aggregate separation is
  strong (pos 0.90 vs neg 0.11) so it's tail-noise/redundancy, not a weak model. At our 99%-precision
  auto-link target it's a NET LOSS; only worth it at a relaxed 98% target, and it needs per-candidate-pair
  inference at serve time. Parked (scores + models in `out/`). **The ceiling for rec@99 is more/cleaner
  labels, not more features.**

## ⭐ How to RE-TRAIN (new session, bigger dataset)

Everything keys off `data/sku_links.json` (+ `_auto`) in the `.worktrees/data` worktree, so
a bigger labeled set just means re-running the same chain. Two prerequisites, then 6 steps.

**Prereqs (once per machine):** the Python venv must exist with CPU torch + sentence-
transformers + sklearn. If `tools/linker_ml/.venv/` is missing:
```bash
sudo apt install -y python3-pip python3-venv          # needs root — ASK the user
python3 -m venv tools/linker_ml/.venv
source tools/linker_ml/.venv/bin/activate
pip install --upgrade pip
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r tools/linker_ml/requirements.txt
```
Node 18+ (repo default). The eval/build scripts are ESM `.mjs` importing the live viz
modules directly (so they never drift from the ranker).

**The shipping classifier is now a GRADIENT-BOOSTED TREE (`export_gbt.py` → `out/gbt_model.json`),
not the logistic blend.** The LR (`train_blend.mjs` → `blend_weights.js`) is kept only as a
graceful fallback if `gbt_model.json` fails to load. The GBT runs live via a vanilla-JS tree
evaluator (`viz/app/linker_page/gbt.js`). It beats the LR decisively (held-out rec@99% 17.6% →
~69%) because the LR has **suppressor-weight pathologies at the tail** — e.g. `woScore` learned a
negative weight, so a zero-name-overlap pair (rum-18 vs whisky-18) got *pushed up* to 0.9; and the
LR under-scored real matches when an embedding vector was missing. Trees don't extrapolate and
route missing values natively, fixing both.

**Re-train chain (2026-05-29 architecture — GBT + 13 group features + enriched embeddings):**
```bash
# 1. mine the dataset — pure Node. sku_texts.jsonl uses skuToTextEnriched (NAME + group-resolved
#    size/abv/year/category tokens). 13 grp* features are computed per pair in featurizePair.
node tools/linker_ml/build_dataset.mjs

# 2. feature columns per pair (det score + sub-factors + 13 grp* + embed_cosine slot) — pure Node
node tools/linker_ml/dump_features.mjs          # embed_cosine = 0 until embeddings exist

# 3. fine-tune the encoder on the ENRICHED text (CPU, ~5 min). e6·s30 is the tuned sweet spot.
#    Also SAVES the checkpoint → out/model_ft (printed at the end) — that checkpoint is what CI's
#    per-build re-encode uses, so it MUST be re-released after every retrain (see §"Shipping the
#    checkpoint" below). --epochs/--scale/--lr/--tag are tunable.
HF_HOME="$PWD/tools/linker_ml/.hf_cache" \
  tools/linker_ml/.venv/bin/python tools/linker_ml/train_embed.py --epochs 6 --scale 30 --skip-base
#   SWEEP RESULT: 3–6 epochs best, scale 30 ≳ 20;
#   16 epochs OVERFITS (lowest train loss, WORST held-out rec@99). Judge held-out, never train loss.

# 4. fold embed_cosine in
node tools/linker_ml/dump_features.mjs          # now fills embed_cosine from embeddings.json

# 5. THE SHIPPING MODEL — gradient-boosted-tree blend (Python venv, sklearn HistGBT)
tools/linker_ml/.venv/bin/python tools/linker_ml/export_gbt.py   # → out/gbt_model.json (trees + missing-routing)

# 6. LR FALLBACK (group-aware) + sanity metrics
node tools/linker_ml/train_blend.mjs            # LR held-out metrics
node tools/linker_ml/make_blend_weights.mjs     # → viz/app/linker_page/blend_weights.js (commit on main)
node tools/linker_ml/eval_gap.mjs               # semantic-gap before/after

# 7. SHIP — three destinations (see §"Shipping the checkpoint" for the full why):
#  (a) CODE on main: gbt.js, group_features.js, blend_weights.js, suggestions/page wiring.
#  (b) ARTIFACTS to the data worktree (LFS), commit on data:
cp tools/linker_ml/out/embeddings.json .worktrees/data/viz/data/sku_embeddings.json
cp tools/linker_ml/out/gbt_model.json  .worktrees/data/viz/data/gbt_model.json
#  (c) CHECKPOINT as a GitHub Release asset (NOT git/LFS) so CI's per-build re-encode picks up the
#      new weights — bump MODEL_VERSION, upload, then commit the bump on main:
echo "$(date -u +%F)" > tools/linker_ml/MODEL_VERSION                       # bump the version
tar czf /tmp/model_ft.tar.gz -C tools/linker_ml/out/model_ft .
gh release create "model-ft-$(cat tools/linker_ml/MODEL_VERSION)" /tmp/model_ft.tar.gz \
  --title "linker encoder $(cat tools/linker_ml/MODEL_VERSION)" --notes "fine-tuned all-MiniLM checkpoint"
# git add tools/linker_ml/MODEL_VERSION && commit on main  → busts CI cache → CI pulls the new asset
#  (d) CLEAN UP once a CI run has used the new checkpoint: delete all but the newest two model-ft-* Releases
#      (§"Shipping the checkpoint").
```

**The 13 group↔group features** (canonical-GROUP level, the dimension neither the token scorer
nor the bi-encoder can see): `grpStoreOverlap/CollideCount/Jaccard/SameSkuShare`,
`grpSizeConflict/Jaccard`, `grpAbvDiff/Both`, `grpYearDiff/Both`, `grpPriceRatio`, `grpCountA/B`, plus (2026-10-24) seven
title features over the groups' member titles (`x*`, see the 2026-10-24 section; formulas shared, not duplicated).
Computed in `featurize.mjs::groupPairFeatures` (offline, **edge-cuts** the scored pair so positives
use PRE-merge groups — no leakage) and `viz/app/linker_page/group_features.js` (live, full groups —
identical to the trainer for cross-group pairs, which is all the live ranker scores since
same-group candidates are filtered). **Keep these two parallel implementations in sync.**
`grpStoreOverlap` is upgrade-discounted (same-store near-identical-name SKUs = a re-list, not a
collision). Feature importances: after `embedCos`/`logDet`, the grp* features dominate.

**Embedding now carries per-SKU group-resolved attributes** (`skuToTextEnriched`): the bi-encoder
gets size/abv/year/category as text tokens (their meaning ALIGNS with cosine — same size → closer).
PAIRWISE relations like store-overlap can't go in the text (a shared token raises cosine, but
shared-store means *less* likely same product) — those stay blend features. No raw store names.

## ⭐ Live integration (CI auto-linker; the `#/link*` pages were removed 2026-10-12)

The prototype is wired into the live ranker — **augmenting, not replacing** the
deterministic scorer:

- **`viz/app/linker_page/blend.js`** — shared `extractBlendFeatures()` + `blendScore()`.
  `featurize.mjs` imports these too, so the live ranker and the eval can't drift.
- **`viz/app/linker_page/blend_weights.js`** — committed weights (`BLEND_WEIGHTS_EMBED` /
  `BLEND_WEIGHTS_NOEMBED`), generated by `make_blend_weights.mjs`. Regenerate after every
  retrain.
- **`viz/app/linker_page/embeddings.js`** — fetches `viz/data/sku_embeddings.json` (the LFS
  vectors file). **Optional**: if absent (e.g. on deployed Pages until shipped), it returns
  null and the pages use `BLEND_WEIGHTS_NOEMBED` — no error, graceful fallback.
- **`recommendSimilar(..., { blend })`** in `suggestions.js` retrieves with the deterministic
  score, then re-ranks the top candidates. `blend` now carries `{ gbt, groupIndex, embedCosFn,
  weights, weightsNoEmbed }`. Per candidate it: `extractBlendFeatures` → `Object.assign` the live
  group features (`blend.groupIndex.features(a,b)`) → score with **`gbtScore` (gbt.js)** when a
  GBT model is loaded, else the linear `blendScore`. SMWS pins stay on top. The callers
  (`auto_link_classify.mjs`, the audit tools; formerly the removed pages) build the blend, `loadGbtModel()`, and
  `buildGroupIndex(allAgg, rules.canonicalSku)` (rebuilt on every rules reload). "Strong" cutoffs
  use the probability scale (`isStrongProb`, `STRONG_*_PROB`).
- **`viz/app/linker_page/gbt.js`** — vanilla-JS tree inference for `out/gbt_model.json` (deployed
  to `viz/data/gbt_model.json` on the data branch). Routes a MISSING embed_cosine via the tree's
  missing branch (mark it NaN, NOT 0 — 0 means "dissimilar" and wrongly crushed real matches).
- **`viz/app/linker_page/group_features.js`** — live `buildGroupIndex()` + `.features(a,b)`; the
  parallel of `featurize.mjs::groupPairFeatures` (keep in sync).
- **Missing embedding vectors are rare in prod now** — `run_daily.sh` RE-ENCODES every scrape
  (`build_dataset.mjs` → `encode.py`, see §"Per-build re-encode (SHIPPED in CI)"), so freshly-scraped
  SKUs get vectors within one cron cycle. If a vector is still missing the GBT routes it via the
  tree's NaN branch (the LR path falls back to no-embed weights) — never a crash.

## ⭐ Production auto-linking (`tools/auto_link_classify.mjs`) + the active-learning loop

A SECOND CI consumer of the live ranker (besides the linker pages): `tools/auto_link_classify.mjs`
runs every scrape in `run_daily.sh` (after the re-encode), reuses `buildEnv` + `recommendSimilar`
+ the GBT blend (so it can never drift from eval/serve), and writes links to
`data/sku_links.json` for any candidate ≥ `autoLinkConfidenceBar` (0.95). Root `CLAUDE.md`
§"Auto-Link Classification + Review" is the spec. **Why it matters here:** the hand-run agent audit
link/ignore decisions are the cheapest way to grow the labeled set precisely where the model is
uncertain — Approve → a positive link, Reject → a curated `ignore` (hard negative). This is exactly
the "mine an IB review queue → grow curated ignores → higher rec@99" path noted in §"Next planned
improvement". So after a wave of reviews, RE-TRAIN (the chain above) to bank the new supervision.
The classifier reads the SAME labels you train on, so a retrain immediately sharpens what it
auto-links next.

## ⭐ Shipping the checkpoint + per-build re-encode (READ BEFORE TOUCHING THE MODEL)

The encoder is hand-trained infrequently (`train_embed.py`); CI re-encodes the catalog every scrape
with the FIXED checkpoint so new SKUs get vectors WITHOUT retraining. Two facts drive the design:
1. **CI must get the checkpoint, but the cron does NOT smudge data-branch LFS** (verified in run logs —
   it regenerates `index.json`/`recent.json`/`sku_embeddings.json` and never `git lfs pull`s `data`).
   An LFS checkpoint would reach the cron as a useless pointer. → The checkpoint ships as a **GitHub
   Release asset**, never git/LFS. (Bonus: zero LFS bandwidth/storage on free tier.)
2. The re-encode output is deterministic, so an unchanged catalog → byte-identical `sku_embeddings.json`
   → no LFS churn; a new LFS version appears only when SKUs actually change.

**Per-build re-encode (SHIPPED in CI):** `scripts/run_daily.sh` runs `build_dataset.mjs` then
`tools/linker_ml/encode.py` (reads `$LINKER_MODEL_DIR`, writes `out/embeddings.json`) and copies it to
`viz/data/sku_embeddings.json`. `.github/workflows/cron_tracker.yaml` sets up a cached venv (CPU torch
+ ST + sklearn, pinned in `requirements.txt`) and restores the checkpoint from the Release asset via
`actions/cache` keyed on `tools/linker_ml/MODEL_VERSION`.

**After EVERY hand-retrain you MUST re-release the checkpoint** (step 7c above), else CI keeps encoding
with the OLD weights while `gbt_model.json`/`blend_weights.js` expect the NEW space — a silent
train/serve skew. The chain: bump `MODEL_VERSION` → `gh release create model-ft-<ver> model_ft.tar.gz`
→ commit the bump on `main` (busts the CI cache → CI downloads the new asset on its next run).
`train_embed.py` prints this checklist at the end of every run.

**Then clean up the old checkpoints.** Keep two `model-ft-*` Releases: the live one and the one before it, for going back. Wait until a CI run on the
new version logs `embeddings fresh`, then `gh release list`, and for each older one `gh release delete model-ft-<old> --cleanup-tag --yes`. This cannot be
undone. On 2026-12-23 the two are `2026-09-24` (live) and `2026-06-06`, so the next retrain deletes `2026-06-06`.

Keep `requirements.txt` (and the
`torch==` pin in `cron_tracker.yaml`) matched to your local venv so CI vectors match the checkpoint.

**Also after a retrain:** `make_blend_weights.mjs` rewrites `blend_weights.js` (commit on `main`); copy
`out/{embeddings.json,gbt_model.json}` to the data worktree (LFS) and commit on `data`
(`pages.yaml` already deploys all of `viz/`). Re-run `tools/linker_eval.mjs` (the deterministic
apples-to-apples reference).

## Files

| File | Runtime | What it is |
|---|---|---|
| `featurize.mjs` | Node ESM | **Shared core.** `buildEnv()` (catalog+vocab+size/price, identical to `linker_eval.mjs`), `featurizeSku()`/`skuToText()` (SKU→shape / embedder text), `featurizePair()` (the feature vector). `FEATURE_KEYS` is the ordered column list — keep in sync with `train_blend.mjs`. |
| `build_dataset.mjs` | Node ESM | Mines `out/dataset_pairs.jsonl` (pos/ignore/hard/random — same logic + seed as `linker_eval.mjs`), `out/sku_texts.jsonl` (embedder inputs), `out/groups.json` (canonical groups), `out/semantic_gap_cases.json` (the benchmark). |
| `dump_features.mjs` | Node ESM | `dataset_pairs × featurizePair → out/features.jsonl`. Fills `embed_cosine` from `out/embeddings.json` if present. |
| `train_blend.mjs` | Node ESM | Logistic regression over the factors. Group-split train/val (FNV hash, 25%), balanced classes, L2. Prints AUC+ / threshold tables vs the raw deterministic score; writes `out/blend_weights.json`. |
| `train_embed.py` | Python venv | Contrastive fine-tune of all-MiniLM-L6-v2 (manual torch MNRL loop — **no `datasets` dep**) with curated hard negatives. Writes `out/embeddings.json` AND **saves the checkpoint → `out/model_ft`** (then prints the re-release checklist). |
| `encode.py` | Python venv | **Per-build re-encode** (run by `run_daily.sh` in CI). Loads `$LINKER_MODEL_DIR` (the Release-asset checkpoint) + `out/sku_texts.jsonl` → `out/embeddings.json`. Deterministic; no retraining. |
| `export_gbt.py` | Python venv | Trains + exports the SHIPPING GBT → `out/gbt_model.json` (sklearn HistGBT; honors `FEATURES_PATH`/`GBT_OUT`). |
| `eval_gap.mjs` | Node ESM | Semantic-gap before/after: det vs cosBase vs cosFt vs blendProb, on the named cases + harvested ≤1-token positives + concrete 0-token examples. |
| `requirements.txt` | — | Python deps, **version-pinned to the local venv** for CI vector parity (CPU torch installed separately via its index URL). |
| `MODEL_VERSION` | — | Checkpoint version string. CI cache key + Release-tag suffix (`model-ft-<ver>`). **Bump on every hand-retrain.** |
| `out/` | — | All artifacts (gitignored), incl. `model_ft/` (the local checkpoint, shipped as a Release asset — see §"Shipping the checkpoint"). |
| `.venv/`, `.hf_cache/` | — | Python env + HuggingFace model cache (both gitignored, in-project). |

## Train/val/TEST honesty (do not break) — THREE-WAY split as of 2026-05-30

All three trainers (`train_embed.py`, `train_blend.mjs`, `export_gbt.py`) split by **canonical
group** with the SAME FNV hash: **`[0,0.15)=TEST`, `[0.15,0.30)=VAL`, `[0.30,1)=TRAIN`**.
The embedder + GBT + LR train ONLY on TRAIN; VAL is for selection; **TEST is never touched
until the final number** (it caught val-selection bias — val rec@99 ran ~10pt optimistic).
The shipped GBT still refits on ALL labels (minus noTrain); the TEST metric estimates how it
generalizes. If you change the split fractions or hash in one file, change all three.

**noTrain pairs are EXCLUDED from EVERY split — train, val, AND test (changed 2026-06-04).** They
were previously *forced into TEST*; that was wrong — a noTrain pair was labeled with info the
classifier can't access, so scoring it "wrong" is expected, not a model failure, and counting it
in TEST falsely depressed rec@99 (**~49% → ~63% just by dropping them from TEST**). They're also
excluded from `report_offenders.mjs`. Before 2026-06-04, `train_embed.py` ALSO leaked them as
positives (via canonical-group membership) and as hard-negs — now keyed off `dataset_pairs.jsonl`'s
`noTrain` flag. See [[feedback_notrain_and_hidden_exclusion]].

**Hidden SKUs (`data/sku_hidden.json`) are excluded from EVERYTHING** at the single chokepoint
`featurize.buildEnv` (mirrors `viz/app/catalog.js`'s per-`(storeId,rawSku)` filter via
`r.storeLabel||r.store`). Stricter than the rest of the system (where hide is presentation-only).
Dropping them removed spurious hard cases and *raised* honest TEST rec@98 (~60%→~71%).

**Report TEST, not VAL, as the headline.** And ALWAYS pair the aggregate with the spot-panel
in `TODO_COOCCURRENCE_FEATURE.md` — this session a change raised TEST AUC+/rec@99 while
regressing the targeted case; only the spot-check caught it.

## Train/serve name parity (do not break)

`featurize.buildEnv` and `linker_eval.mjs` keep the **FIRST non-empty** listing name per SKU
to MATCH `viz/app/catalog.js::aggregateBySku` (the serving aggregation). Keeping the *longest*
name (the old rule) was a train/serve skew — the model scored different text live than in
training. Don't reintroduce longest-name.

## Graph-structural feature — `crossEntityConflicts` (SHIPPED 2026-05-30)

The independent-bottler residual (Cadenhead Benriach↔Jura wrongly scored ~0.80) is fixed by a
**graph-structural** blend feature, NOT raw co-occurrence. `crossEntityConflicts` (in `blend.js`)
counts unshared-distinctive cross-token pairs that are mutually-exclusive ENTITIES:
`coocCount(x,y)==0` ∧ both `df≥WELL_ATTESTED_DF_MIN(20)` ∧ both `degPerDf<ENTITY_DEGPERDF_MAX(1.1)`
∧ not `fuzzyVariant`. Lifted TEST rec@99 62.4→**68.9%**, AUC+ →0.9844, Jura 0.80→0.50, gap
unchanged (350/350). Full narrative + the dead-ends in `TODO_COOCCURRENCE_FEATURE.md`.

- **The insight:** a node's `degree/df` (distinct co-occurrence partners ÷ its listings)
  separates token TYPES — TRAIT (`oloroso` 1.58, broad unrelated company, low clustering) vs
  DISTILLERY (`jura` 0.75, same few bottlers repeat). That "entity vs descriptor" line is what raw
  co-occurrence and df-gating couldn't see. Discovered from the graph, **no hardcoded vocab.**
- **Vocab support:** `vocab.js` `coocMap` is now `Map<token,Map<token,count>>`; new `coocCount(a,b)`
  + `dfOf(term)` exposed. `coocSet` still returns the inner map (`.size`/`.has` unchanged).
- **DO-NOT-FORGET overfit lesson:** more graph features (clustering, centrality, deg/df-as-feature)
  push VAL rec@99 up but TEST DOWN. The whole win is ONE feature. Judge TEST, never VAL; a forward-
  selection that improves VAL while TEST falls is overfitting — STOP. rec@99→95% needs more/cleaner
  labels + embedding work, not more features.

## Next planned improvement

Open follow-ups (see `TODO_COOCCURRENCE_FEATURE.md` RESOLVED §): (a) a `degPerDf` entity-conflict
wall in the CLASSICAL `scorePairWithVocab` (lift deterministic AUC; re-validate via
`linker_eval.mjs`); (b) global token canonicalization of spelling variants (`john→johnnie`); (c)
mine an IB review queue from high `crossEntityConflicts` to grow curated ignores (the real path to
higher rec@99).

## Metrics that matter

A wrong auto-link corrupts a canonical group, so the headline is **recall at ≥99%
precision** (positives vs ignores+hard), then **AUC+** (vs hard negatives). `eval_gap.mjs`
covers the semantic class the embedding uniquely targets. Measured before/after lives in the dated
retrain notes at the top of this file (the `RESULTS.md` scratch report was deleted).

## Hard-won notes

- **No `datasets` / no root mid-session.** sentence-transformers 5.x `.fit()` needs the
  `datasets` pip package; we can't install mid-session, so training uses a **manual torch
  MNRL loop** (`train_embed.py`). Keep it that way unless deps are pre-installed.
- **The embedding is the strongest single feature** but raw cosine over-links a few
  near-duplicate editions/sizes → it can hurt the ≥99%-precision tail. Two defenses, both
  in place: (1) the blend keeps the deterministic hard-rule features (size/abv/edition/
  concept), (2) `train_embed.py` trains against curated ignores + mined hard negatives
  (`--no-hard-negs` to ablate). When adding more labels, prefer adding `ignores` for the
  confident-but-wrong pairs — they sharpen the precision tail most.
- **embeddings.json is ~39 MB** (12.6k × 384, gitignored). For a much larger catalog,
  consider float16 or a binary sidecar.
- **`skuToText()` feeds the NAME only.** Size/ABV/edition stay as deterministic vetoes
  (embedding raises recall, hard rules protect precision — `CLASSIFIER_PLAN §5`). If you
  want the embedding to disambiguate size/strength too, change `skuToText()` and re-train.
