# Recent-SKU audit, 2026-12-18 (listings first seen 2026-11-10 → 2026-12-18)

Scope: the 1,284 listings first seen since the last audit, plus every canonical group touched by one of
the 282 links made in the window (156 groups). Two questions: **missed links** and **bad links**.
Haiku judged; Opus verified every link, every review, every unlink and two ignore samples. Working
files: `audit/recent-2026-12-18/` (git-ignored; `HANDOFF.md` has the full run log, `links_table.md`
every link added with its live GBT score).

**Main use of this report: improving `tools/auto_link_classify.mjs`.** The two sections after
Result list every CI mistake and miss this audit found, grouped into failure classes with a fix idea each.

## Result

| | Count |
|---|---|
| Links added | 59 (Waves A–D, review pass, 3 orchestrator fixes) |
| Links removed (real unlinks, with ignores) | 6 (5 CI auto-links + 1 second Glasgow edge) |
| Ignores added | 1,781 |
| Hides added | 54 rows / 39 skus (one Haiku sweep over all 1,288 new names; 2 false flags dropped) |
| Data-quality notes (no link to remove) | 5 (below) |
| Left undecided (`LEFT_UNDECIDED.jsonl`) | 69 |
| Data branch after | 6,615 links (from 6,654: +59 −6, and 92 group-redundant duplicate CI edges pruned by the applier, groups unchanged), 72,085 ignores, 949 hides, 40 collision splits |

Ignore samples: 29/30 (Waves A+B; the miss was a Bundles-rule case, fixed) and 15/15 (Wave D).
One wrong ignore was caught by the applier's transitive check (Dictador 12 "Reserva" vs "Solera 12",
same rum, already one group) and dropped. Cost: ~8–9% weekly in all (estimate was 3–5%) and ~50% of one 5-hour window: Haiku judges + one Sonnet review ≈ 2–3% weekly, the Opus orchestrator ≈ 3.7M Opus-eq ≈ 4% weekly (183 calls, two compactions). Orchestration, not judging, is the cost to cut: Wave E (51 pairs) was judged inline by Opus, cheaper than two agents.

## CI auto-linker: wrong links (all `auto-classify`, all above the 0.95 bar)

| CI link | Score | Failure class | Fix idea for `auto_link_classify.mjs` / features |
|---|---|---|---|
| 151147 → 145658 KWM "Living Souls Bowmore 7 Year" joined the Batch #1 group (Highlander / ARC / Strath "Batch #1") | 0.974 | **Batch re-release.** KWM's name states no batch; it is Batch #2 (different ABV), listed the same week as Strath's "Batch #2" (623295) | Hold (don't auto-link) a new SKU when the target group's names state a batch / edition / release number the anchor lacks, and especially when another recent listing states a *different* batch. Feature: "batch/release number on one side only" and "conflicting batch numbers" |
| 717705 → 1030018 Glasgow 1770 Peated Release 1 | 0.961 | **Size not parsed:** W&B "500M" means 500 ml; the target is 700 ml | Size parser (`viz/app/linker_page/size.js`): accept `\d+M\b` and `.375`-style forms. A size conflict should be a hard veto |
| u:e4413f40 → upc:506056832464 GlenAllachie 15 ↔ White Heather 15 | 0.977 | **Blend vs single malt** under one owner (White Heather is GlenAllachie's blend) | Veto when one side says "blended"/a blend sub-brand and the other "single malt"; a sub-brand token present on one side only should weigh heavily |
| 853609 / u:664741ee → id:1077224 Elijah Craig Toasted Barrel ↔ Toasted Rye | 0.975 / 0.969 | **Style word: rye vs bourbon** | Style veto: "rye" on one side vs "bourbon"/no rye on the other, within one brand |

All five sit at 0.96–0.98. The "above-bar is weak evidence" note in CLAUDE.md holds: these are not
borderline scores, they are missing vetoes.

## CI auto-linker: missed links (59 added; full list with scores in `audit/recent-2026-12-18/links_table.md`)

Live GBT prob at audit time, by class:

| Class | Examples (prob) | Fix idea |
|---|---|---|
| **Above the bar but never emitted** | TBWC Blended Grain 30 u:81a453b7 ↔ 895811 / 376266 (0.997); Kaiyo Mizunara (0.966); Boann Marsala (0.964); Arran Sauternes u:85fe03fd ↔ u:74d526e9 (0.959); Writers' Tears Double Oak (0.957); Bard Cinder & Smoke (0.956); Rebel 10 Single Barrel (0.953) | **Investigate first: cheapest recall win.** The anchors were first seen 2026-11-20 → 12-17, so inside CI's 25-day window for days–weeks (Keg N Cork 2026-12-04 / 12-08, Marquis 12-11). Suspects: candidate blocking (no shared "distinctive" token for ALL-CAPS Keg N Cork names?), `--top K` truncation, or the prob crossing the bar only after the group grew. Re-run `auto_link_classify.mjs --dry-run` on these anchors and see where each drops |
| **Near misses 0.90–0.95** | Pulteney 1982 G&M (0.948), English Harbour 90th (0.942), Little Brown Dog trio (0.906–0.938), High West Cask Collection ×2 (0.903 / 0.928), Adelphi Teaninich 10 (0.928), Kilchoman Family Collection (0.919), Springbank 5 100 Proof (0.912), JD gift pack, Glenfarclas Family Cask 2669 (0.910), Ledaig 9 Bordeaux (0.908) | Feature work, not a lower bar. Most share a cask number, vintage or edition token that the model under-weights |
| **Independent bottler: vintage on one side, age on the other** | MoM Invergordon 2009 ↔ 16 yo (0.071); LBD Burnadjacent 1989 ↔ 36 yo; LBD Jura 2008 ↔ 17 yo; Signatory Benrinnes 1995 ↔ 30 yo (0.772); Collab 46 yo (0.769); Stronachie 10 (0.187) | Strath's "Distillery - Vintage Bottler" format is consistently low. A feature that reconciles vintage + age (vintage + age ≈ bottling year in a plausible range) and a bottler-alias match would lift a whole class |
| **Spelling / abbreviation / tokenisation** | Planteray "PX XO" ↔ "PXXO" (0.166); Old Grand Dad ↔ Old Grandad (0.572); "Legaig" typo (0.72); Forty Creek "Lmtd Edition Unity" (0.079); Finlaggan "Sherry Fin" (0.293); Woodford "DOUBLE DOUBLE OAKED … 90.4 PROOF" (0.389); Yellowstone "SFC" (0.434) | Joined-token matching (split/merge adjacent tokens), edit-distance-1 brand tokens, abbreviation expansions (Lmtd, Fin, SFC) |
| **Bottler prefix on one side** | Decadent Drinks Candlekitty 15 (0.023); Fruitful Spirits Cigar Malt 16 (0.017); James Gin by James May (0.210); Remus Release VII ↔ Repeal Reserve Series VII (0.078) | Add these bottlers to the linker alias list (`viz/app/linker_page/brand_aliases.js`); treat a bottler-only token on one side as neutral |
| **Bundles / combos** | Springbank 15 + Kilkerran 12 combo ↔ Springbank 15 (0.020); Springbank 5 + Raasay duo (0.000) | Expected under policy (a combo holding an allocated bottle links to it). The model has no "contains X" notion; probably leave to audits |
| **Same-store duplicates** | BSW Alberta Reserve 375 ml and 1.75 L each listed twice (0.845); Keg N Cork Old Grand Dad 7 twice | Same store + same size + near-identical name should be a strong positive |
| **New-release year suffix** | Glenturret 25 / 30 "2026 Release" (0.68 / 0.55) | Year suffix on one side only is common for annual releases; weigh it like a batch number (neutral unless both sides state different years) |

## Bad links: data-quality notes (no link to remove)

- 151469 (KWM): "Kill Devil Foursquare 14 Year" on the code BSW uses for the 19 Year: collision-split candidate.
- 352351 (Tudor): "Collingwood Town Collection Double Barrel" on the plain Collingwood code.
- 883095: Canadian Liquor Store "Case of 6" on the single-bottle Fettercairn 18 code.
- 131922: Canadian Liquor Store "Case of 3" on the Glentauchers 1979 code.
- 148701 (BSW): Maligne Range Amber Mountain at $615 (others ~$100): store price error.

## Runbook lessons

1. **Apply bad-link fixes before judging misses.** The wrong Bowmore link made KWM's group summary
   read "Batch #1", so the miss judge proposed an IGNORE of the correct 151147 ↔ 623295 link
   (permanent if applied). Caught in Opus verification. Either apply bad-link unlinks first, or
   regenerate group summaries after them.
2. **Bad-link judging on whole groups works** once the prompt says "batch stated on one side only plus a
   price gap = doubtful": it flagged the Bowmore group. 23 groups flagged, 5 real.
3. **Partial-generator waves** (`wave.sh <wave>`: union → filter_recent → dedupe against judged keys →
   prelabel) let judging start ~8 min after the generators; Waves A–E followed each generator. The
   all-anchors page replay is the long pole (~105 min with 10 shards on this machine).
4. **The rest-batch prompts lacked the policy's Bundles rule** (the one sampled wrong ignore was a
   Springbank duo). Added for Wave D; make it part of the template.
5. **The applier's transitive-ignore refusal is a safety net for judge errors** (Dictador). Do not reach
   for `--force` without reading the pair.
6. **Hide sweep**: one Haiku agent over all new names is cheap and found 39 hides.
7. Commit an audit only after CI's next push (this big run pushed 23 min after starting). When the push leaves `sku_links.json` / `sku_hidden.json` untouched (no new auto-links), restoring the pre-pull copies equals re-applying; otherwise re-apply every proposal (`reapply.sh`).

## Auto-linker structural gaps (beyond features)

1. **No self-correction.** A CI link is final. Nothing re-checks a group when a newer listing states a
   different batch / size / year (Bowmore Batch #2 appeared the same week CI joined KWM to Batch #1).
   A cheap per-run check: flag groups where listings state conflicting batch / release / size tokens.
2. **CI never emits negatives.** Every ignore comes from paid audits; below-bar pairs CI scored are
   discarded. Logging its 0.90–0.95 near-misses (and veto hits) to a file would give the next audit a
   ready worklist.
3. **One-way 25-day window.** A listing is never re-anchored after `--since 25`, even when its score
   later rises as groups grow (Keg N Cork listings first seen 2026-11-20). Re-anchor groups that
   changed this run.
4. **Retrain due.** Last retrain 2026-10-24; since then ~1,800 ignores and ~60 links were added, many of
   them exactly the hard batch / size / style negatives in the tables above.

## Follow-ups (suggested order)

1. Investigate the "above the bar but never emitted" class (cheapest, likely a pipeline bug).
2. Add the vetoes from the wrong-link table.
3. Retrain with the new labels.
4. Add the self-correction check, near-miss logging and re-anchoring of changed groups to CI.
5. Collision splits for 151469 (Kill Devil 14/19) and 352351 (Collingwood Double Barrel) (data branch, independent of the above).
