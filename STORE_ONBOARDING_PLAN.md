# Store onboarding plan (started 2026-10-16)

The build-side sequel to `STORE_HUNT_HANDOFF.md` (research, closed). This file is THE todo list: work it
top to bottom, tick boxes, and update **Current position** at every stop so a fresh session can resume
from this file alone.

**Current position (2026-12-11; resume here):**
2026-12-11 resume: weekly 13%, 5h 0%. Owner scope this session = **group 2 only**, token-tight. Agent g2a (International
Liquor, LightHouse Bay, Co-op merge + proof) launched; g2b (iOrders/Evolution, StoreRav, Always) follows. Owner answers:
g2a DONE (`wave7b/REPORT.md`; 39 calls, ~2% weekly / 13% 5h): LightHouse Bay built (Barnet `onHandOnly` option),
Co-op chain merge built (chain-whisky 23 + chain-rum 4; no chain gin; before/after 0 changes; price-lowering skipped,
prices 100% equal). International Liquor DROPPED (owner 2026-12-11; Shopify domain parked, new internationalliquor.ca is a
brochure with no catalog; row in `docs/dropped-stores.md` §OUT). Owed: one live staged Barnet before/after (only an
offline 15,784-row check was done); `check_store_registry.mjs` for lighthousebay (NEXT 5).
g2b DONE (`wave7b/REPORT2.md`, staging `wave7c/`; 43 calls, ~1% weekly / 6% 5h): `src/platforms/iorders.js` +
`evolutionliquor` (413 rows, all `u:`, every item `is_available` = NO stock signal; MINIATURES skipped) + `alwaysliquor`
(112 rows, `u:`; hide candidate Southern Comfort Whiskey Liqueur). **StoreRav Liquor 23 NOT built**: API works but no
storefront url exists, no stock signal, last product update 2026-08-29, mainstream-only → DROPPED (owner 2026-12-11; `docs/dropped-stores.md` §OUT). Owed before launch: a strict
old-vs-new Barnet staged scrape (fold into the NEXT 5 re-scrapes).
**GROUP 2 COMPLETE** (weekly 16%, 5h 19%). Owner: continue → group 3 agent g3a (gulp.js extraction + legacy 0-change
proof + Clayton) DONE (`wave5/REPORT.md`; 16 calls, ~1% weekly): `src/platforms/gulp.js`, legacyliquor = thin config
(fresh before→after back-to-back, 678 rows, 0 diffs), `clayton` 339 per-variant rows; slugs for the rest in
`wave5/PROGRESS.md`. g3b (mylsbr, mylsct, wclfraser, wclkerrisdale, berezanlangleysouth, coalharbour, marinegateway)
launched (weekly 17%, 5h 22%). In PARALLEL (owner: use the 5h window, keep ≥15% headroom → stop new launches at
~85% 5h): g4a (Wix module + mixtale, downtownliquor, macoliquor) and g4b (Liquor Bank, Abasand, deVine, ABE) launched.
g4a DONE (`wave7a/REPORT.md`): `src/platforms/wix.js` + mixtale 165 / downtownliquor 170 / macoliquor 173 (collections
incomplete → collections + `barnetSpiritKind` name classification, recall-biased: beer/RTD leaks are hide candidates in
the report; price = shown, tax basis ambiguous, cart check optional). NEXT 5 Haiku metadata agent running in parallel.
g4b DONE (`wave7d/REPORT.md`, staging `wave7d/stage/`): liquorbank 177 (prices are THOUSANDTHS; rum/gin collections
empty now), abasand 323 (pre-tax per JSON-LD; prices not spot-checked vs live page; POST probes were sandbox-blocked),
devine 62 (shown price), albertabeerexchange 58 (pre-tax `price_excl`; seltzer/RTD/soju leaks → off-category agent).
ALL BUILD GROUPS COMPLETE. Last 4 stores.js entries added: `check_store_registry.mjs` = 118 adapters, 118 entries, 0
ERROR (abasand logo is a weak square icon).
NEXT 5 metadata DONE for 16 keys (`meta3/REPORT.md`; initials logos: mixtale, berezanlangleysouth, devine; Clayton /
Marine Gateway logos are 297 / 556 KB: downsize before launch; no city line for marinegateway, lighthousebay, liquorbank,
devine). STILL MISSING stores.js entries: evolutionliquor, alwaysliquor, albertabeerexchange, abasand (short Haiku
follow-up after g4b; gate = `node tools/check_store_registry.mjs` 0 ERROR).
Quality pass (owner 2026-12-11: maximise real skus + keep out non-W/R/G in code, not just the hide list): DONE inline:
Crown / Liquorano `other` now filtered by `barnetSpiritKind` (`ajax_catalog.js` `keepName` option; Crown other was
249/304 off-category). RUNNING: SKU agent (shopnsave, evolution, always, wow, legacyliquorab, borderline, mixtale;
report-only for liquorbank/ABE) + off-category agent (stores with ≥3 leaks; staging `audit/onboarding/offcat/`).
Re-scrape harness (`audit/onboarding/rescrape/`, replaces NEXT 5's "two re-scrapes"): `run_regress.sh` = HEAD code then
working-tree code back-to-back over a copy of the 36 live DBs (old-vs-new proof incl. Barnet); `run_new.sh` = one staged
pass of every not-yet-live key (continues from the last pass, snapshots to `snapshots/<ts>/`, log `passes.log`).
Speed: `run_new.sh` defaults `CATEGORY_CONCURRENCY=12` (tracker still serialises per host). Run regress + new in
PARALLEL only after checking their host overlap (shared Barnet hosts etc.: two processes don't share host pacing).
Owner plans a WEEKEND (12-12/13) compute session for these runs, so there is a datapoint before §5 next Fri/Sat.
MANUAL ONLY, no timers, and NOT run on 2026-12-11 (PC off within 45 min; runs need ~1–2 h each). **NEXT SESSION, FIRST
ACTION: start `bash audit/onboarding/rescrape/run_regress.sh` (background), then `run_new.sh` after it (sequential:
shared hosts), and keep the PC on ~3 h.** A second `run_new.sh` pass ≥3 h later (same day or next) gives the stability
comparison. Both scripts are written and syntax-checked but have never run end to end. SKU matching (§5) next Fri/Sat;
UI pass with or after it, tested LOCALLY (viz/serve.js) before any deploy (owner worried about it).
Crown + Liquorano `other` category KEEP BOTH (mis-filed Crown rums not captured); gulp = `quantity > 0` + preview-host
urls; Liquorano = shown price (owner yes). Crown stock = KEEP the badge: a 2026-12-11 recheck of 80 badge-free rows
found quick-view qty ≤0 on 32, but those include obvious staples at large negatives (Woodford −98, Jack Daniel's
1.75 L −82), so the count is not maintained and cannot mark stock; every page sampled shows Add to Cart.

**Earlier position (2026-11-24; nothing ran between 2026-11-06 and 2026-12-11):**
2026-11-24: owner paused again. At that point weekly was 49% (resets ~2026-11-27) and 5h was 18%, and 10–15% weekly
could not be spared. Resume Thu 2026-11-26 or Fri 11-27 if tokens remain, else after the weekly reset. At resume, read
the meters (`usage` skill) and agree a weekly check-in cap with the owner first (proposed: 70%). Re-estimate
2026-11-24 (the 11-07 table below still holds): groups 2–4 = 6 Sonnet agents (2 per group, the splits in each
PROGRESS.md) + Haiku NEXT 5 + orchestration. `forecast.py` METER-ADJ gives 7–9% weekly / 47–59% 5h. Realistic is ×~1.5
for output- and debug-heavy builds: **10–15% weekly, 70–110% 5h (one 5h reset mid-way)**, ~5–6 h of agent wall time
plus ≥3 h between the NEXT 5 re-scrapes. After the reset: 16–37% weekly (pre-audit, UI pass, launch).
Also uncommitted from 2026-11-24 (not onboarding): `maltsandgrains` added to `STORES_SMALL_DEFAULT` in
`cron_tracker.yaml` (+ CLAUDE.md, `docs/ci-and-run-observability.md`). Reason: Malts & Grains dropped an allocated
Chichibu on 2026-11-24 and the big-run cadence missed it. Owner may commit it on its own, ahead of the launch.
Owner plan (older): build groups 2–4 + NEXT 5, then the pre-audit + UI pass, then §6 launch. NO interim commits.
Before quoting any cost, read `~/.claude/claude-usage-budgeting.md` and ask the owner for a meter reading.

DONE 2026-11-06 (reports under `audit/onboarding/`):
- NEXT 1 `rescrape_AB.md`: SKU keys stable over a week.
  - Pre-audit L3 item: 17 same-store same-sku url pairs (Liquor Ex Outlet 13; some are different products under one
    code, e.g. Bols Geneva vs Genever).
  - Live bsw / sierrasprings / whiskydrop have the same class.
- NEXT 6 `fixes/REPORT.md`: 1.6 readers throw; size.js reads "LT"; linker eval + GBT identical. Not done:
  `featurize.mjs::loadHiddenSet` and `src/utils/sku_hidden.js::loadHiddenSet` still swallow errors.
- NEXT 3 `hide/REPORT2.md`: `hide/judged.tsv` 1,738 rows; Malibu kept everywhere (owner); 31 unsure rows wait for
  the launch proposal.
- NEXT 2 `recheck9/REPORT.md` + addendum. Owner rulings:
  - INCLUDE International Liquor, LightHouse Bay, Coal Harbour, Marine Gateway, Alberta Beer Exchange.
  - DROP Central City Bridgeview, Edgemont, New Happy, 99 Liquor Link and Barnet 418 / 488 / 502 / 632 / 666 (stale);
    Queens Cross (boring).
  - Shawnessy still empty.
  - Staleness rule (owner): three quiet weeks is not death. Stale = no product added in ~a year (platform creation
    dates) or a provably frozen feed (beer quantities frozen for weeks).
- `docs/dropped-stores.md`: 120 rows, linked from CLAUDE.md. Add a row in the same session as any future drop.
- Build group 1 `wave6/REPORT.md`:
  - Files: `src/platforms/ajax_catalog.js` + `src/stores/thecrowncellars.js` + `src/stores/liquorano.js`; index.js
    after createStrath; staged in `wave6/stage/`.
  - Crown first run 20 min (quick_product sku hydration), steady 4.5 min. Liquorano 5 min cold, 1.7 min steady.
  - Platina not built (duplicate of Crown).

FIRST: ask the owner the open questions below (AskUserQuestion) and put the answers into the agent briefs.

NEXT: one Sonnet agent at a time. Brief: "follow `audit/onboarding/BRIEF_waves.md`; CONTINUE from
`<dir>/PROGRESS.md` (its dated 'Added after this file was written' section overrides its 'Next'); return the report as
your final message". I save it as `<dir>/REPORT.md` (a successor's as `REPORT2.md`) and update PROGRESS.md / this
block after each agent. BRIEF_waves.md holds the stop rule (~45 min / ~100 tool calls); a successor continues. A
long-running agent at a large context cost ~+2% weekly per 15 min on 2026-11-06.
- **Group 2** (`wave7b/PROGRESS.md`, anchor createCoop):
  - Calgary Co-op chain (Instacart 12350) MERGED into `coop`: chain whisky / rum / gin categories after the 7 WOW
    categories; lower price only when the chain is cheaper.
  - iOrders module (Evolution) + StoreRav + Always.
  - International Liquor: key `internationalliquor`, template `borderlinebottles.js` + case-of filter.
  - LightHouse Bay: key `lighthousebay`, Barnet 752 host `shop.lighthouseliquor.ca`, template `beaconlanding.js`;
    in stock = `on_hand > 0` (NOT `available_for_sale`); dedupe ids.
- **Group 3** (`wave5/PROGRESS.md`, anchor createLegacy):
  - Pull a `src/platforms/gulp.js` module out of `legacyliquor.js`; AFTER diff vs `wave5/db_legacy_before/` must show
    0 changes.
  - Stores: clayton, mylsbr, mylsct, wclfraser, wclkerrisdale, berezanlangleysouth, plus Coal Harbour (CHLS
    `ayjrpbmkbq`, `coalharbourliquorstore.com`) and Marine Gateway (RSMG `hcnrbmzlgq`, only
    `marinegateway.preview.gulp.tech`).
  - Gulp price = PRE-TAX.
- **Group 4** (`wave7a/PROGRESS.md`, anchor createTudor): Wix ×3 + Liquor Bank + Abasand + deVine (shown price) +
  Alberta Beer Exchange (key `albertabeerexchange`; Lightspeed paging trap and details in that PROGRESS.md).
- Then **NEXT 5**: metadata + logos for every new key (Haiku, `meta2/BRIEF.md` pattern), then two re-scrapes ≥3 h apart.
- DONE 2026-12-11: `featurize.mjs::loadHiddenSet` and `src/utils/sku_hidden.js::loadHiddenSet` now throw on a missing /
  corrupt `sku_hidden.json` (tested: data worktree 895 entries; missing dir → ENOENT). Viz loaders still `.catch`.
- Owner decisions 2026-12-11: Evolution KEEP as price-only (no stock signal; my call, owner delegated). Live `liberty`
  tax-in: LEAVE. Malts & Grains small-scrape change ships WITH the launch commit. **REMIND OWNER next session: re-check
  Berezan Langley South (API 503 on 12-11); drop + `docs/dropped-stores.md` row + remove adapter/index lines if still down.**
  Owner cart checks 2026-12-11: MLS (gulp) PRE-TAX confirmed (checkout adds PST 10% + GST 5% + deposit); Mixtale (Wix)
  charges GST $0.00 at checkout → its shown price is TAX-IN (recorded as shown per the rule; reads ~5% high vs AB peers;
  Downtown / Maco unchecked); Abasand page = scraped price exactly, cart adds GST → PRE-TAX confirmed. Short codes are
  real CSPCs (Abasand Crown Royal 750 "SKU 1487" = live `001487` at arc/bcl/bsw): keep the `id:` zero-pad path.
  Quality pass results: `offcat/REPORT.md` (shared `src/utils/nonspirit_names.js::isNonSpiritName`, wired into 11
  stores), `skufix/REPORT.md` (wowliquor `handTypedUpc` 67% → 35% `u:`; no codes exist for shopnsave / evolution /
  always / legacyliquorab). Finishing agent (`finalfix/`): filter into 7 more stores, ABE `ean`, greenrock parser
  (site dropped `data-product_sku`), wow short-code regression. DONE + REVIEWED by me 2026-12-11 (`finalfix/REPORT.md`, stage
  `finalfix/stage/`, 0 failed): re-counted the staged DBs myself (ABE 57 = 52 CSPC + 5 upc; borderline 2,483 all CSPC;
  greenrock 400 CSPC + 1 u:; legacyliquorab 368/647 u:; mixtale 153 upc / 8 u:; wow 289 upc + `001487` Crown Royal 750 /
  96 u:; shopnsave / evolution / always 100% u: (no code exists)); read `nonspirit_names.js`, `handTypedUpcSku`,
  `greenrock.js`. Unexplained: wow's first finalfix run gave 33.6% u: vs 24.8% on the second; the weekend passes will show
  whether its keys are stable.
  **Greenrock DROPPED 2026-12-12** (prices still hidden on re-check; owner ruling 2026-12-11): dropped-stores row added,
  adapter / logo / index.js / stores.js entry removed → 117 adapters, registry 0 ERROR. Pass 1 (started before the
  removal) still scraped it; ignore `greenrock__*` in the snapshot comparison.
  WEEKEND 2026-12-12: run_new pass 1 + run_regress started 12:40 PT in parallel (no shared hosts).
  PASS 1 DONE (`snapshots/20261212-1240`, 18 min, 80 stores, 24,488 live rows; failed = berezan HTTP 503 on all 4
  categories again + abasand whisky "swept 1956 of 1976", whose rum/gin re-sweep got 1976: Ecwid offset paging drifts.
  FIX: `abasand.js` now unions up to 3 sweeps; re-run into the stage at 13:00 → 322 rows (whisky 208), so the pass 1
  snapshot lacks abasand whisky (pass 2 shows it as NEW: expected). Wow `u:` 25% (matches the earlier 24.8%). Empty
  categories (liquorbank rum/gin, valueon japanese, suttonplace spiritcanada, bklwinemerchants other, petris
  spirits-other) are filtered/small buckets: re-check in pass 2. u:-only stores as expected (always, shopnsave,
  evolution 100%; legacyliquorab 58%).
  REGRESS DONE (`regress/`, 36 live stores): the new code adds NO failure and NO churn vs HEAD (pass 2: price changes 0,
  restored 0). Only diffs are intended: coop gains other-whisky 359 / chain-whisky 23 / chain-rum 4 (0 sku/url overlap
  with its old categories), rmwsb gains scotch-whisky, Sierra Springs drops 1 red wine (non-spirit filter). Both
  passes fail the same LIVE stores, which CI fails too (pre-existing, not onboarding): rmwsb HTTP 404 since ~2026-11-18,
  highpointbws priceless since ~11-24, silversprings empty API since 12-04, sherbrooke + everythingwine CF 403.
  Owner to decide whether to fix those before launch.
  LIVE FIXES 2026-12-12 (owner go): silversprings moved Barnet → own Woo site (silverspringsls.com): adapter rewritten on
  the Store API, old startUrls kept so DB files persist; staged run over live DBs: 413 live, 313 price changes (the
  one-time ~5% tax-in step, owner accepted), 97 new / 48 removed (web catalog lacks Crown Royal / CC etc.: honest),
  run 2 all zero. rmwsb moved Woo → custom PHP site: REBUILT (`audit/onboarding/rmwsb_rebuild/`, staged `stage2/`):
  398 live (whiskey 19, scotch 137, world 124 new key, rum 62, gin 56; 2 `u:`), run 2 all zero, ~11 min/run (a stock
  POST per listed product: listing includes sold-out), pre-tax (checkout GST = 5% of card price), 5 spot-checks match.
  First live run flips the old Woo-url rows; real codes should migrate via skuKey rematch (watch at pass 2). The 2oz
  pour products (`149233s`-type codes → `u:`) are hide candidates for §5.
  highpointbws: shop config `disable_prices: true` (no web prices anywhere) → DROPPED (owner): adapter deleted, stores.js
  entry + logo kept for history, NEW rule in `orphan_dbs.js` (no-adapter store → listings flipped removed; tested on a
  staged copy: 363 flipped), dropped-stores row with a check-back note (~2027-02). 116 adapters, registry 0 ERROR.
  SEQUENCE (owner 2026-12-11): weekend = heavy compute runs (regress + run_new pass 1) + Greenrock re-check → wait ~a week
  → run_new pass 2 + compare + Berezan re-check → §5 SKU matching / hide pass (Haiku judges) → local UI pass → launch.
  PASS 2 DONE 2026-12-18 (`snapshots/20261218-1136`, 16 min, 79 stores, 24,455 unique; removed 683 = 401 greenrock
  retire + ~280 normal week churn; Baseline 113 price changes = a real 15%-off sale; the 6 empty categories still empty
  = small filtered buckets, OK; abasand whisky stable at 210). Failed: berezan (503 3rd time) + coalharbour (gulp feed
  emptied: every tag "not found", totalCount 0) → BOTH DROPPED (owner 2026-12-18): adapters, index lines, stores.js
  entries, CITY lines, logos removed; dropped-stores rows added. 114 adapters, registry 0 ERROR.
  rmwsb live-migration check (`rescrape/livefix/`, staged over live DB copies): the old Woo `whiskey` file held scotch
  too, so the narrower american-whiskey scan (28/52) tripped `merge.js`'s <60% partial-scan guard every run (old rows
  pinned live). FIX: whiskey gets a new startUrl (new file); the orphan sweep retires the old file (52 flipped). Re-run:
  28 / 142 / 122 / 62 / 59 live, 0 partial-scan warnings; rum / gin old rows restored by sku. silversprings: 0 guard trips.
  2026-12-18 ~13:25 PT in flight: §5 stage build (`tools/onboarding_stage.sh --stage audit/onboarding/s5/stage
  audit/onboarding/s5/db`, db = pass-2 snapshot minus the 3 dropped stores; log `s5/stage.log`); Sonnet agents: hide
  pass (→ `hide/candidates3.*`, judged.tsv rows wave `p2`), logo downsizing + city lines, report-only review of the
  new platform modules. NEXT: run every generator on the s5 stage, count pairs, quote the Haiku judge cost.
  ~13:45: stage BUILT (its final embedding assert failed: 264/9,914 non-wave vectors differ; 215 are group-mates of
  wave rows, 19 in groups the 12-18 recent-SKU audit changed, 30 unexplained = 0.3%: checkpoint fine; the assert
  should skip group-mates of wave skus, not only wave skus). DONE: logos (10 files <17 KB, hintonliquor real logo,
  devine city edmonton; liquorbank kept AB + calgary (owner 2026-12-18: unknown; site advertises Greater Vancouver shipping, no address: may be wrong, re-check); lighthousebay =
  Sechelt, no city key); hide pass p2 (714 cands → 199 hide / 510 keep / 5 unsure + 24 re-unsure; keeps were
  regex-labelled); review → `s5/REVIEW_platforms.md`. RUNNING: Sonnet fix agent (gulp url-derived sku + price
  fallback, iorders $NaN, Woo JSON-parse / 403 throw; staged tests in `s5/fixtest/`), Sonnet generator agent
  (`s5/stage/work/gens/`, batches → `work/batches/`), Haiku re-judge of p2 keeps (→ `hide/rejudge_keeps.tsv`).
  DONE ~14:00: keeps re-judge (504/510 confirmed; Red Tassel → hide). Shared-diff review (no bug; barnet chain per-sku
  "" price fix applied; rest in `s5/REVIEW_platforms.md`). Launch prep: `hide/build_hidden.js` →
  `hide/sku_hidden.proposed.json` (949 existing + 422 new; 111 judged rows absent from every DB = now filtered in code,
  correctly skipped; apply on the data branch at launch, AFTER the other session's audit commit) and
  `s5/LAUNCH_GIT_ADD.md` (7 groups). Stray `viz/img/stores/wclkerrisdale.png` deleted. UI-review agent was blocked by a
  permission rule (browser/server); do §5b with the owner.
  Fix agent DONE: gulp sku strict (whole-string 6-digit CSPC / id: / else u:, no url-derived ids) + price throws,
  iorders price throw, Woo JSON-parse + 401/403/404 throw, wix var rename. Staged (`s5/fixtest/`): 0 sku changes on 6
  gulp stores (legacyliquor 6 u:→u:), 0/0/0 New/Removed/price on 12 stores; registry 0 ERROR. ajax_catalog stock badge
  stable (liquorano, thecrowncellars), no live sold-out spot check. UI review → `s5/UI_REVIEW.md` (§5b agenda).
  VPN: dead since ≥2026-11-01 (`fopen: Permission denied` on `sudo wg setconf /tmp/...`): colordevino, highlander,
  gull, elbow, sherbrooke, everythingwine data frozen since 10-12..11-12. Fix in `scripts/vpn_up.sh` (root file under
  /etc/wireguard, error surfaced); owner commits it EARLY (2026-12-18) to test with a small vpn=true dispatch.
  RESUME HERE (2026-12-18 ~13:50 PT, before a compaction):
  - VPN fix COMMITTED + pushed by owner (main 0dad30a622). Test dispatch run 50394156766 (colordevino,highlander,
    vpn=true, is_retry=true): its tunnel step was still running after ~7 min (normal ~10 s) → read its log when
    done (`gh api repos/brennanwilkes/spirit-tracker/actions/jobs/<job>/logs | grep vpn:`); check the step's
    hang (handshake loop?).
  - PC OOM-crashed TWICE from the generator agent launching ~30 node processes at once. Replaced by
    `s5/stage/work/gens/run3.sh` (xargs -P3, NODE heap 5 GB, `.done` markers, re-runnable/skips done jobs); started
    in background, progress in `gens/run3.out`. When 30/30 done: union via `tools/audit_coverage_check.js --root
    s5/stage --union-out`, MISSING 0 per generator, filter to `work/new_skus.txt` (gens/filter_new.js exists),
    `audit_undecided_pairs.js --root … --union … --compact` → `work/batches/`, count, quote Haiku judge cost.
    Do NOT resume the old generator agent (it relaunches everything at once).
  - UI quick fixes done (uncommitted): "36 stores" copy → "100+" (index.html ×2, manifest), lazy logos on #/stores.
    Owner UI decisions still open (`s5/UI_REVIEW.md`): item-page store list cap/grouping, store-picker search /
    grouping / chip row, index.json 28 MB (measure gzip first), 3 close colour pairs.
  UPDATE ~14:00: VPN FIXED + verified (run 50394156766: `vpn: ok (egress 212.104.215.131 …, probe JSON HTTP 200)`,
    colordevino + highlander all 7 categories OK). UI owner decisions: item store list = My stores + 10 rows spread
    over cities (cheapest-ish) + "Show 10 more"; picker = search box; colours recoloured (abasand #9F15C1,
    whiskydrop #B12582, craftcellars #0F8A38); index.json = launch as is (gzip 2.2 → 3.5 MB; index.json is also read
    by the linker/audit tools so a slimmed format must be a separate browser file; post-launch). Sonnet agent
    building item list + picker search (test site `s5/uitest/`).
  ~14:00 owner: "go for it on all" UI extras. Running: logo agent (crestwood/mixtale/devine/abasand), stats agent
    (#/stats all-group at 115 stores, test site `s5/statstest/`). QUEUED for the item/picker agent once it reports:
    item-page price chips wrapping to 3 rows + city presets for new towns; #/stores page search (reuse picker
    search) + city grouping. Owner bar: every page good at desktop 1280 / iPad 820+1180 / iPhone 390; item page
    "super slick, space filling and even". Generators restarted PAR=6 HEAP 3.5 GB (~0.3 GB each) 13:56; VPN scrape
    of elbow/gull/sherbrooke/everythingwine dispatched (run 50396559948, vpn=true, is_retry=true).
  ~14:01 live-site spot check: 237 random live rows (3 per new store, seed 18) in `audit/onboarding/spot/sample_{0,1,2}.tsv`,
    3 Haiku agents per `spot/BRIEF.md` (curl + extraction script, verdict per row; report = final message, I save it
    as `spot/RESULT_<N>.md`). Owner goal: confident every store produces accurate data at launch. Live-store
    staleness checked: only sherbrooke/elbow/gull/everythingwine (VPN run) + rmwsb/highpointbws (launch code) stale.
  ~14:05 DONE: logos (crestwood/mixtale/devine → real .png, abasand og:image 256px; stores.js paths updated);
    item list + picker search round 1 (agent; step 12 not 10 so 1/2/3/4/6-col grids end even). Round 2 agent
    running per `s5/uitest/BRIEF_round2.md` (re-sort on reveal, OOS gap, 2 cols at 820, chip row, city presets,
    #/stores search + city groups). Stats agent still running.
  ~14:20 DONE: stats chart capped (12 cheapest + grey median of the rest, "Show all" toggle; tested on SYNTHETIC
    bundles only: re-check on real data after launch); UI round 2 (OOS gap, 2 cols at 820, phone chip row scrolls,
    city presets already complete (8 cities), #/stores search + city groups, shared `storeMatchesQuery` in
    store_set.js). uitest logos blank = stale copied img dir, not a bug.
  POST-LAUNCH (owner 2026-12-18): (1) rework #/stats for 100+ stores like the item Summary view ("basically useless
    in its current form"); (2) index.json slimming (separate browser file); (3) LCBO/SAQ as reference stores per
    docs/lcbo-saq-feasibility.md option B; (4) email-trigger project (Malts & Grains); (5) #/stores collapsible
    city groups if wanted.
  ~14:30 RESUME: spot check samples 1+2 back → `audit/onboarding/spot/FINDINGS.md` (issues list for ONE Sonnet
    investigation agent once sample 0 lands). Still running at compaction: spot sample 0 agent; VPN run 50396559948
    (elbow/gull/sherbrooke/everythingwine; check `vpn:` line + per-store Done lines); generators `gens/run3.sh`
    PAR=6 (`gens/run3.out`, `.done` markers; ~1.5-2.5 h from 13:56). UI work all done + reviewed (my one fix:
    `.storeSetSearch` font-size → var(--text-lg)). LCBO/SAQ confirmed post-launch (owner).
- §5 scope (owner 2026-12-11): audit ALL new listings for link precision AND recall (not just `u:` rows), and in the same
  pass flag rows that need `sku_hidden.json` (off-category leftovers the code filters let through; the agents' hide
  candidate lists in each wave REPORT + `hide/judged.tsv` 31 unsure rows feed it).
- Then, after the weekly reset: §5 pre-audit (run the generators first, count candidate pairs incl. the L3
  same-store same-sku pairs, quote a firm cost), §5b UI pass (owner input first), §6 launch (`git add` hand-off).
- LAST, after §6 (owner 2026-11-24): re-open the email-triggered scrape project,
  `~/spirit-tracker-api/EMAIL_TRIGGER_PLAN.md` (status "proposed"). First target: a Malts & Grains mailing-list email
  starts an immediate `maltsandgrains` scrape, because allocated drops sell out faster than even the small cadence.

Remaining cost estimate (2026-11-07; low end = one agent per group, high end = a successor each):

| Step | Who | Weekly % | 5-hour % |
|---|---|---|---|
| Group 2 | 1–2 Sonnet | 1.5–3.5 | 10–25 |
| Group 3 | 1–2 Sonnet | 2–3.5 | 13–25 |
| Group 4 | 1–2 Sonnet | 2–4 | 13–28 |
| NEXT 5 metadata + re-scrapes | Haiku + scripts | 1–1.5 | 7–10 |
| loadHiddenSet fix | me / Sonnet | ~0.3 | ~2 |
| Orchestration | Opus | 1–2 | 7–13 |
| **This week** | | **~8–15** | **~50–100** |
| §5 pre-audit | Haiku judges | 10–25 | 70–170 |
| §5b UI pass | me + Sonnet | 5–10+ | 35–70+ |
| §6 launch | me | 1–2 | 7–14 |
| **After the reset** | | **16–37** | **~110–250** |

Owner questions: all answered 2026-12-11 (see Current position). Still report-only: live `liberty` looks tax-in
(1.27× BCL).

**Position 2026-10-30 (~13:30 PT, kept for its rulings and done-list):**
Owner rulings today: **NO interim commits** (not even live-store fixes): build the whole plan, fix bugs found on the
way into the same launch build, commit everything at launch (§6). Hide policy: moonshine + vodka hidden, brand 3x50
mini packs kept (CLAUDE.md §Hidden Listings). Sierra: minimal change. Shawnessy: add once its catalog exists.

Done 2026-10-30:
- Wave 2–4 metadata + logos: `98 adapters, 98 stores.js entries, 0 error(s)` (`audit/onboarding/meta2/REPORT.md`; new
  CITIES lethbridge). §5b leftovers: 7 initials tiles (crestwood / hintonliquor / greenrock 403 from home IP), TAG's
  white-only logo, weak Horseman / Sundance logos, 4 city calls to confirm (in the report).
- Hide judge (Haiku, brief `audit/onboarding/hide/BRIEF.md`): w1a + wave3 + wave4 → `hide/judged.tsv`, 383 rows =
  166 hide / 195 keep / 22 unsure after the owner rulings (`hide/REPORT.md`).
- Woo fake-CSPC fix: platform option `skuFromPostId` (default true = old behaviour); Wave 4 stores pass false;
  `woo_sku_guard.js` deleted; Wave 4 skus identical before / after. Of the LIVE Woo stores only Sierra is affected
  (sherbrooke unprobeable: CF 403). Work dir `audit/onboarding/woofix/`.
- Sierra (live): `skuFromPostId: false`, so only NEW code-less products get `u:`; the 13 existing post-id keys stay
  (same url → `merge.js` `pickBetterSku` keeps them; staged run: 0 of 3,033 keys changed); the `145014` Speyburn /
  Koval split already exists on data. Plus `allowShortBody` on its own Store API scan: American Whiskey (exactly 200 =
  2 × perPage → `[]` page 3) had FAILED in 15 of the last 40 runs; verified on a staged copy.
- Shop N Save REBUILT: the site is now custom Next.js (RSC stream); bespoke `src/stores/shopnsave.js` with a
  count-checked re-sweep; stage `audit/onboarding/shopnsave/stage/` = 151 rows (124 distinct), all `u:`; the store's
  `unit` is appended to sizeless names (sizes readable 25 → 133 / 151). Hide candidates: Smirnoff 50ML, Red Tassel
  (vodka), Pimm's No. 1, Eau Claire Cherry Gin 6 Pack CLS (RTD), Bumbo Cream.
- Shawnessy: NOT built (empty web catalog) → §9 recheck, config recorded there.
- Scrape A of Waves 2–4 (12:18–12:21 PT, `bash audit/onboarding/stage_rescrape.sh A`): exit 0 everywhere; W2 2,325
  rows; W3 5,043 (530 price changes = Borderline store-wide 5% sale + Legacy AB sale ending: real); W4 fine except
  Shop N Save (since rebuilt; dropped from the script's W4 list).
- The Oct 24 linker retrain was already SHIPPED (main `eb22ba491f`, data `6ba34ad333`); stale "pending" docs fixed.

**NEXT, in order:**
1. **Scrape B** was scheduled as a background job (sleep → 15:25 PT) in the compacted session. Check
   `audit/onboarding/rescrape.txt` for `run B` lines; if missing after ~15:35 PT, run
   `bash audit/onboarding/stage_rescrape.sh B` by hand. Then ONE Haiku agent compares `waveN/stage/db_A/` vs
   `db_B/` + the B reports in `waveN/stage/reports/` (New / Removed / price; flag ANY sku change per store).
2. **Shop N Save stability:** one more scrape ≥ 3 h after its `run_3` (~13:05 PT):
   `DATA_DIR=audit/onboarding/shopnsave/stage/data/db REPORT_DIR=audit/onboarding/shopnsave/stage/reports node
   bin/tracker.js --stores shopnsave` from the repo root (expect exit 3, New 0, Removed 0).
3. **Hide pass** (Haiku, same brief, append to `hide/judged.tsv`): Wave 1 chains / w1b lists, Wave 1 scrape-A gains
   (Wave 1 step 5 below), Stage 0, Wave 2 (run `wave2/scripts/hide.js` to make candidates), scrape-B new rows, the
   Shop N Save candidates, and the 22 unsure (may read price / url). The `data/sku_hidden.json` proposal is built at
   launch.
4. **Waves 5–7** (§3 Stages 6–8; brief `audit/onboarding/BRIEF_waves.md`; ~20 keys; est. 6–8% weekly, 40–55% of a
   5-h session). The owner was about to choose the launch shape: all 4 Sonnet agents at once (gulp, Crown Cellars +
   Platina, Wave 7 split in two) or Waves 5 + 6 first. Ask again. Wave 5 first extracts a shared gulp module from
   the LIVE `legacyliquor.js` (staged before / after output must be identical) and settles the gulp ~15% price gap
   with the pre-tax rule; Wave 7 compares the Calgary Co-op chain storefront's prices with `coop` (merge or split).
   Give each agent its own anchor line in `src/stores/index.js`.
5. Metadata + logos for Waves 5–7 (Haiku, `meta2/BRIEF.md` pattern); two re-scrapes ≥ 3 h apart.
6. §9 recheck on / after 2026-11-06 (incl. Shawnessy).
7. Linker: teach `viz/app/linker_page/size.js` the "LT" spelling ("1.75LT", "1.14 LT"); re-run
   `tools/linker_eval.mjs` and check the GBT before the pre-audit.
8. §5 one pre-audit (run the generators first, count pairs, quote the cost: est. 10–25% weekly), §5b UI pass
   (5–10%), §6 launch.
Spend 2026-10-30 (fresh weekly window): ~1.0M Sonnet + Opus orchestration, est. 6–8% weekly (no meter reading
taken). Remaining plan est. ~25–45% weekly.
Background processes: the scrape-B sleep job (intentional). Headless Brave PID 337480 (started Oct 5) belongs to an
older session: an orphan; the owner can `kill 337480`.

**Previous position (2026-10-21 ~18:45 PT, end of session 5; the owner will start a FRESH session, no compact):**
Wave 1 done to pre-audit level (steps 1–4; scrape B passed); zero-row chain guard; pre-tax `net_price` (verified);
chains take the LOWEST price; Angry Otter = 25 shops; failure-reason logging DONE. Chain re-scrape C (18:22–18:40,
25-shop AO + lowest price) PASSED: 0 failures, zero-row guard silent; AO +36 new (the 9 small shops' bottles),
36 price changes (lowest-price rule), 6 removed; Mid Island / Neighbourhood ±1 (`wave1/stage/run_C_chains.log`).
**Waves 2, 3, 4 ALL BUILT (10 + 13 + 7 keys = 30; Liquor Baron skipped), reports saved, nothing running. NEXT:
metadata + logos for the 30 new keys (Haiku), a ≥ 3 h re-scrape of all three wave stages (stability), hide list, then
Waves 5–7.** (Historical recovery notes, in case a wave report is ever missing: shared brief
`audit/onboarding/BRIEF_waves.md`; work dirs `audit/onboarding/wave{2,3,4}/`; index.js anchors W2 after
`createArcGuisachan`, W3 after `createLiquorama`, W4 after `createMarquis`). Their final reports went to session 5
only, so **a fresh session first takes stock per wave**: `ls audit/onboarding/waveN/` (`REPORT.md` exists → done),
adapters registered in `src/stores/index.js` after the wave's anchor, `waveN/run_<key>.log` + `waveN/stage/data/db`
per store; `pgrep -af "bin/tracker.js|node "` for anything still running (an orphaned agent's scrape: let it end).
Missing report → launch ONE Sonnet agent per unfinished wave: "follow BRIEF_waves.md; CONTINUE wave N: these
adapters exist (list), verify each (re-run its staged scrape + checks), build the rest, return the report"; save
the returned report as `waveN/REPORT.md`. Store lists: §3 Stages 3–5. Then, in order: metadata + logos for every
new key (Haiku, like Wave 1 step 4: `audit/onboarding/wave1/meta/BRIEF.md`; initials SVG fallback
`wave1/meta/initials_svg.js`), step 5 hide list (all waves), Waves 5–7 (§3 Stages 6–8; gulp needs a shared module
first), then §5 one pre-audit (after a weekly reset), §5b UI pass, §6 one launch. Owner budget: weekly usage was
92% at 18:45 (resets Oct 23 12:00 PT); ~95% target, 97% = wrap up.**
Stages 0, 1.1–1.4, 2.0 done (1.5, 1.6 open). Owner rulings (session 3): **Wave 1a + 1b are built together and share
ONE pre-audit**; Berezan 47 → Wave 5 via gulp WB; barnetnetwork.com run time: "most efficient and robust, giving up is
not an option" (→ `hostIntervalMs: 500`, see Stage 2 chains note). Measured: big CI runs take 19–21 min, plus a
~20-min follow-up run after each (looks like the failed-store retry).

32 new Wave 1 keys are registered (68 adapters): `johnb`, `midislandcoop`, `angryotter`, `neighbourhood`, 15 w1a, 13 w1b.
Reports: `audit/onboarding/wave1/{chains,w1a,w1b,meta}/REPORT.md` (+ `platform/` for 2.0); first staged DBs in each
`<dir>/stage/data/db/`; the WAVE stage is `audit/onboarding/wave1/stage/` (`keys.txt` = the 32 keys). Shared agent brief
`audit/onboarding/wave1/BRIEF.md` (reuse it for later waves). Subagents cannot Write report files: have them return the
report as text and save it yourself. **Next, in order:**
1. [x] **Classifier fold (session 4):** `barnetSpiritKindWide` folded into `src/utils/barnet_spirits.js`
   (`barnet_spirits_extra.js` deleted; one `barnetSpiritKind` for every Barnet store). The wide pass runs for any
   category the category tests leave undecided (no generic-bucket guard); `NOT_CAT` gained PORT / SHERRY / ARMAGNAC /
   CALVADOS / GRAPPA / SOJU / BAIJIU / APERITIF / AMARO / SCHNAPPS / ABSINTHE / OUZO / SAMBUCA / AQUAVIT; cask-finish
   rewrite (`RUM BARREL` → CASK) runs before both name passes; `CAPT MORGAN`, `ANGOSTURA` added. After scrape A:
   fixed `NO 3` (gin) matching "DISARONNO 375" / "GALLIANO 375" / "MARASCHINO 375" (now `\bNO\.? ?3\b`), and the wide
   pass now rejects TAWNY / IRISH MIST / EGG NOG / DISARONNO / GALLIANO / MARASCHINO / MOONSHINE. Those fixes are NOT
   in scrape A's DBs (scrape B drops those rows). sku 148432: left as is (shop 684 files that whisky under RUM;
   category-first stays right for every other row; cost = one double row at Angry Otter).
2. [x] **Northgate:** new platform option `itemUrl` (`barnet_network.js`, single-shop only); Northgate rewrites
   `store.northgatelrs.ca/products/<id>-<slug>` → `barnetnetwork.com/shop/180/products/<id>-<slug>` (verified 200 with
   the product page) and throws on any other url form. Scrape A confirms every Northgate url is on barnetnetwork.com.
3. [x] **Re-scrape every Wave 1 store twice, ≥ 3 h apart** into `audit/onboarding/wave1/stage/`.
   - Scrape A DONE (2026-10-21 10:03–10:17 PT, one process, all 32 keys = the big-run shape): **14 min 20 s wall**,
     exit 0, FAILED none, 9 transient retries (all recovered), 0 real 429 / 503, 0 `u:`, 0 dup urls. Log
     `stage/run_A.log`. Counts vs first scrapes: most stores ±0–3%; recall gains from the fold at thelanding +61 (+29%),
     midislandcoop +59 (+17%), langleyliquorstore +32 (+26%), cheersliquor +25 (+22%), liquormart +13 (+23%), johnb
     +11, northgate +11. Gained / lost rows: `stage/diff_vs_first_scrape.tsv` (258 rows; the 7 lost ones classify fine
     now, so they are stock movement). Comparison script: `node audit/onboarding/wave1/stage/compare.js` (vs first scrapes; rewrites the tsv).
   - **Scrape B DONE (15:40–15:53 PT): SKU stability PASSES.** 13 min 25 s, exit 0, FAILED none, 0 retries, zero-row
     guard silent (chains 860 / 410 / 369). 7,790 rows: New 43, Removed 16, price changes 2, and 0 sku changes. Removed =
     8 post-A classifier fixes (Disaronno ×2, Galliano, Back Porch Maraschino, Egg Nog, Graham's Tawny, Irish Mist,
     Angostura whisky → rum) + 1 shop re-file (Kavalan No 2, Urban scotch → whiskey, same sku) + 7 sellouts. New =
     mostly mainstream restocks (Drinks 4 Less 23, Cook St 11). Report `stage/reports/2026-10-21T22-56-35Z.txt`.
   - (was) Scrape B: NOT before 2026-10-21 13:17 PT. Same command, into the same stage (it is the second run there, so
     merge counts show New / Removed between A and B = the SKU-stability check, §4 step 4):
     `S=$PWD/audit/onboarding/wave1/stage && /usr/bin/time -v env DATA_DIR=$S/data/db REPORT_DIR=$S/reports node
     bin/tracker.js --stores $(cat $S/keys.txt) > $S/run_B.log 2>&1` (run in the background). Then per store: Removed
     and New counts from `run_B.log` "Done in" lines (expect small; a big Removed at one store = an unstable sku or a
     classifier change, check which: scrape B includes the post-A classifier fixes above, so their rows show as Removed).
4. [x] **Metadata + local logos (session 4):** 32 `viz/app/stores.js` entries, 26 local logos in `viz/img/stores/`,
   colours by CIEDE2000 (min new ΔE 10.9), new CITIES kelowna / nanaimo / revelstoke (+ existing `arc` = Kelowna Harvey
   Ave). `node tools/check_store_registry.mjs` exits 0 (68 / 68). Six stores have no logo and four a weak one, plus
   city judgement calls: `audit/onboarding/wave1/meta/REPORT.md` (owner may swap logos). `.crs` (Mid Island's hosts)
   is a real public TLD (Federated Co-op's), so those product urls work; Mid Island's `url` is its Berkeys host.
5. **Hide list:** consolidate the reports' hide candidates (`w1a/hide_candidates.tsv`, chains + w1b lists, and from
   scrape A's gains: Malibu ×6, Southern Comfort ×12, Yukon Jack, Fireball ×20 (owner: flavoured whisky stays
   visible, so Fireball is NOT a hide), Bumbu Creme, Pimm's) and the Stage 0 ones (0.2 / 0.3) into `data/sku_hidden.json`
   entries, judged per row (policy in CLAUDE.md §Hidden Listings). Judge against scrape B's DBs (final rows). Write
   them as a proposal file in `audit/onboarding/wave1/hide/` and apply at go-live, data commit first.
6. ~~Wave 1 pre-audit, then go-live~~ SUPERSEDED (owner, session 5): Wave 1 waits; the single pre-audit (§5) covers
   every wave's final staged scrape + Stage 0's Co-op / RMWSB files (`tools/onboarding_stage.sh`), then one go-live (§6). On the first CI big run also watch barnetnetwork.com for OVERLOAD / 429 (CI egress may be throttled
   where home was not).
**Owner rulings, session 5 (2026-10-21 grill):**
- **ONE launch for the whole program, not per wave:** the owner commits no store code until ALL waves (~82 keys: Wave 1
  = 32 built, 50 to build in Waves 2–7) are built, tested and pre-linked. So §5 / §6 run ONCE at the end: build
  every wave → one final staged scrape of all new keys → one pre-audit (new↔new pairs across waves included) → one
  go-live. Wave 1's pre-audit is NOT run separately. Prerequisites for that launch: deploy `validate.ts` (> 64
  stores), the §5b UI pass (filtering / grouping / locations at ~118 stores, incl. 1.5), budget the first big CI run. Backup
  for the long uncommitted tree (owner runs it): temp-index snapshot to branch `onboarding-wip` (command in the
  session-5 chat; never checks out, never pushes).
- **Pre-audit waits for the weekly usage reset** (no Haiku spend before it). Measured scope: Wave 1's ~1,964 distinct
  live SKUs include only **366 not already in the catalog** (CSPC overlap); plus Stage 0's ~450 Co-op / RMWSB.
- **Chain guard = zero-row check: BUILT** (`barnet_network.js` chain branch): throws when any chain location returns
  0 RAW rows (pre-filter, so a shop with no gin is fine); stateless; partial drops are left to the 48 h flip-flop
  suppression. Stub-tested (throws); live counts 2026-10-21 all ≥ 150 raw per location (`wave1/rnd/loc_counts.js`).
- **9 small AO shops: measure first** (script, no agent): products the 16 shops don't carry, then decide.
- **Price basis RULING (owner, end of session 5): record the PRE-TAX price wherever it can be determined accurately**
  (a pre-tax value the store's own data provides, or a division only when the store's tax setup is certain); never
  guess. **Any ambiguity → use the number the store gives us** (its shown price, unadjusted). Consequences:
  Barnet = `net_price` (already recorded for normal rows: John B / Cheers / Hope / Select / Beacon unchanged;
  Silver Springs keeps its history, NO +5% step). **Sale rows: SETTLED + FIXED.** Barnet fields: `net_price` = pre-tax
  CURRENT price (sale included); `sale_price` = tax-in current; `regular_price` = tax-in regular (Silver Springs
  Aberfeldy 12: 63.67 / 66.85 / 78.85; 58 of 252 rows on sale). The ratio follows each product's tax class (Cheers:
  liquor ×1.15, soda / Advil ×1.12, water / pickles ×1.05). The OLD picker took `sale_price` when `is_sale`, so live
  Silver Springs recorded its sale items 5% high (tax-in) and the rest pre-tax. `barnetPickBestPrice` now returns
  `net_price` only ("" when missing; 0 of 4,974 AO rows lack it). **Verified** (staged run of the 5 tracked Barnet
  stores from copies of their live DBs, `rnd/price_stage/`): Silver Springs 133 price changes, ALL exactly ÷1.05;
  High Point 2 real −$2 moves; ARC / New District / Vintage 0; no failures. At launch Silver Springs' ~133 on-sale
  rows step DOWN ~4.8% once (price-drop alerts possible; consider suppressing that one run's Silver Springs drops). Later waves: add a per-store
  "tax basis" check to §4 (Shopify taxes-included setting, Woo tax display, gulp ×1.15); Malts & Grains gets the same
  direct check (a switch = one-time step at launch). Earlier notes below (shown-price idea) are superseded.
- (superseded) Price basis R&D notes. Owner's first principle: never fudge public numbers; headline public price; trust
  users (shipping, codes, checkout-only sales, taxes, fees are all unknowable). Investigate which number Hope / Cheers / Select / Beacon DISPLAY (net or sale = net × 1.15), whether
  ×1.15 is really tax, and other stores that quietly include tax (Malts & Grains suspected; BC vs AB rates differ).
  No tax normalisation and no UI flag decided yet.
  **Found (session 5):** the Barnet storefront shows `SHOP_CONFIG.net_prices ? net_price : sale_price` (`price2` when
  `use_price2`; a scheduled `discounts_obj` discount overrides both); Beacon has `net_prices: true` (shows net = what we
  record). Our `barnetPickBestPrice` ignores SHOP_CONFIG and takes `sale_price` whenever `is_sale`, so a sale row at a
  ×1.15 shop may be recorded tax-in. Survey script `wave1/rnd/price_basis_survey.js` (every Barnet shop: flags + shown
  vs ours) runs after scrape B. A peer-ratio survey of the 36 tracked stores (`wave1/rnd/tax_ratio_survey.js/.tsv`)
  CANNOT detect tax-in: markup alone spreads medians ×0.86–×1.20 and 10–25% of rows sit at ×1.05 almost everywhere
  (Malts & Grains ×1.082 looks like premium pricing, not proof). Tax-in needs per-store direct evidence.
  **Survey result (`rnd/price_basis.tsv`, 62 shops, 60–84 rows each):** shops whose page SHOWS a tax-in price we do not
  record: John B (sale = net × 1.15 on 59/60, `net_prices: false`; NEW find), Cheers (51/60), Hope (60/60), Select
  (60/60), and the TRACKED Silver Springs (AB: sale = net × **1.05** = GST, shown ≠ ours on 55/84). Beacon is ×1.15
  but shows net (`net_prices: true`) = ours. Every other shop (all tracked BC Barnet, all chains) shows exactly what
  we record. Scheduled discounts (`discounts_obj`) already match ours except 3 Drinks 4 Less rows (a tequila).
  So ×1.15 / ×1.05 is BC GST+PST / AB GST, and the storefront itself picks which one the shopper sees.
- Data worktree's 6 untracked `johnb__*.json` (2026-10-09 test scrape): DELETED with owner OK (session 5).
- Barnet gift categories: `NOT_CAT`'s `GIFT` drops every Barnet category named GIFT… (John B's 13 GIFT PACKS rows).
  Owner: indifferent, so LEFT AS IS; gift packs filed under a spirit category are still tracked.
- **AO R&D RESULT (session 5, `rnd/ao_analysis.txt`, full raw fetch of all 25 shops `rnd/ao_raw/`):** 412 products
  carried by ≥ 2 of the 16 shops; **89% have one price everywhere** (the earlier 85% was a sample). The 52 deviating
  shop-rows: 23 = a LOCAL SALE (`is_sale`, regular = the chain price; 17 of them at shop 701 alone: Tomatin CS $78 vs
  $115, Talisker Storm $80 vs $109, Empress Rose $45 vs $57), 22 = a shop priced higher (two price tiers on a product,
  e.g. Hibiki Harmony $163.69 at 3 shops vs $136.39 at 3, JW Blue $350 vs $320: looks like stale / older price lists),
  6 lower (shop 702 a few cents–$0.50 under), 1 ×1.15. No tax-basis split (sale = net at every AO shop). So the chain
  prices centrally; differences are local sales + a few stale tiers. Majority vote hides shop-only sales, but the
  pinned url opens one shop whose page shows its own (usually majority) price. 9 small shops: 6–92 in-stock W/R/G
  each, 43 products none of the 16 carry, mostly mainstream (Bacardi, Captain Morgan, Jameson, minis); interesting:
  JD Single Barrel "Angry Otter 94" store pick (685), Yellowstone single malt (688), Old Forester 1897 (689), Plantation
  20th XO + Tamnavulin sherry (692), Mount Gay Black Barrel + Ron Botran 15 (134). Risk: tiny shops (682 has 6 rows)
  are the likeliest to trip the zero-row guard and fail the whole chain.
  **Owner (end of s5): ADD all 9** (done: `angryotter.js` now 25 locations, small shops last by size; not yet
  scraped) **with failure logging good enough to review after ~2 weeks** → **DONE (session 5 agent)**: `run_all.js`
  records `reason` (message + `(cause.code)`, ≤ 200 chars), `main.js` prints `[[FAILED-REASON]]` lines, `report.js`
  shows `✗ Store | Label: reason`, `run_daily.sh` writes `failed: …` body lines (`|| true` for set -e), docs + CLAUDE.md
  updated; dry-tested (scratch harness), real `git commit` cleanup untested. Review: `git log origin/data
  --format=%B | grep '^failed:' | sed -E 's/[0-9]+/N/g' | sort | uniq -c | sort -rn`. SAFE TO COMMIT NOW (no store goes
  live): `run_all.js`, `report.js`, `run_daily.sh`, docs, CLAUDE.md; `main.js`'s sentinel waits with its held edits
  (without it the report text still carries the reason). Original TODO text: today a failure leaves
  only `FAILED(n): Store | Label` in the data commit (`run_all.js:52` pushes no reason; the error text lives only in
  the Actions log). Carry the error message into `report.failedCategories`, print it with the sentinel, and have
  `run_daily.sh` write one `failed: <store> | <cat>: <reason>` line per failure into the commit body (first-line
  format unchanged; `docs/ci-and-run-observability.md`). Review = `git log data --format=%B | grep "chain location"`.
  **Price rule: owner leaning "ONE store, LOWEST price"** (asked what a "stale low tier" is; answered: two price
  groups on a product, e.g. Hibiki $164 ×3 / $136 ×3; whichever is old, each shop's own system price is factual).
  Lowest's real catch: the pinned url opens one shop, often not the cheap one; a one-shop sale becomes a chain-wide
  price drop (alerts). **Owner confirmed: LOWEST in-stock price for every merged chain** (AO, Mid Island,
  Neighbourhood). DONE: `mergeChain` takes the lowest price (name/img from the first config-order shop carrying it;
  url pin unchanged), unit-checked; adapters + `docs/writing-store-scrapers.md` updated. Not yet scraped with it.
- **Angry Otter merge: R&D before keeping it ONE store.** 15% of products price differently across locations; owner
  does not want 16 AO stores. Find the pattern: per-shop sales (`sale_price` vs regular)? tax / price basis? stale
  rows at some shops? one shop's pricing policy? Decide ONE (majority), ONE (other rule) or a few groups after.
- **Logos: every store needs one.** Find real logos; where none exists, generate a simple initials SVG (store colour).
  DONE for the 6 missing (`wave1/meta/initials_svg.js` → `viz/img/stores/<id>.svg`, store-colour tile, dark ink:
  angryotter AO, brentwoodcoop BC, kingedward KE, logansliquor LL, sappertonliquor SL, tenthoncentral 10C; registry
  0 errors). Optional later (cheap Haiku, after the reset): real logos for those 6 + the 4 weak (thelanding,
  northgate, nesters, midislandcoop); never King Edward's DataDome site.
- Hope / Liquor Mart: KEEP (they move; drop only months-frozen catalogs). Re-sweep is generic in the platform.
Uncommitted and safe to commit: `viz/app/cloud.js` (cap 256), `~/spirit-tracker-api/src/validate.ts` (deploy the
worker before any wave passes 64 stores), `tools/check_store_registry.mjs`, `tools/onboarding_stage.sh`,
`.github/workflows/cron_tracker.yaml`, `CLAUDE.md`, docs, the two plan files, `src/CLAUDE.md`, and (session 5) the
failure-reason logging: `src/tracker/run_all.js`, `src/tracker/report.js`, `scripts/run_daily.sh`.
**Commit hold until the ONE launch (owner, session 5):** every new `src/stores/*.js` (all waves), `src/stores/index.js`,
`src/main.js` (`hostIntervalMs` + the `[[FAILED-REASON]]` sentinel), the Barnet platform edits
(`src/platforms/barnet_network.js` incl. zero-row guard + lowest-price merge, `src/utils/barnet.js` pre-tax picker,
which steps Silver Springs' ~133 sale rows down ÷1.05, `src/utils/barnet_spirits.js`), the 0.2 / 0.3 adapter edits
(`coop.js`, `rmwsb.js`), `viz/app/stores.js` + new `viz/img/stores/*`: committing any of them puts un-audited
listings or empty stores live.
`src/stores/sierrasprings.js` is an unrelated 2026-10-17 change (wine / ABV filter): owner reviews it separately.

## How to work this file
- One stage at a time. Inside a stage, run agents **sequentially** (≤ 3 in parallel only for independent
  stores on the same platform): a session-limit stop then costs one cheap resume, not ten.
- Models: Haiku for mechanical work (metadata, logos, scrape checks, link-judgement batches); Sonnet for
  adapters, design and judgement; the Opus orchestrator only dispatches, reads ≤ 40-line reports and
  updates this file.
- Every agent writes to `audit/onboarding/<stage>/` (gitignored) and ends with a short report. Record the
  outcome here, not in chat.
- After a session-limit stop: `SendMessage` each interrupted agent to continue. Never relaunch.
- Before each stage and at session close: `pgrep -af python3`, `pgrep -af "brave|chrom"`; list orphans,
  don't kill other sessions' processes.
- The owner commits. Hand off `cd <dir> && git add <files>` per commit group (main vs data worktree).

## 1. Owner rulings (2026-10-16)
- **Admission is wide on purpose:** after a v1 pass that was too narrow, the owner admitted every v2 store
  (§2), cheap BC Barnet shops included.
- **Bar (soft ~50 distinct W+R+G):** include anything genuinely useful: rare/dusty, allocated, indie
  bottlers, single cask, cask strength, "interesting staples" such as Benromach (pricing data). Stores
  stocking only mainstream (JW + Fireball) are not worth it. Flavoured whisky is irrelevant except as a
  "mostly boring" signal.
- **Liveness:** drop only TRULY frozen catalogs (nothing touched for months, e.g. "since 2022"). No movement
  for a week is fine; some stores update rarely.
- **Chains:** default to ONE store per chain (like BSW / Co-op / Wine and Beyond): scrape every location and
  merge. Split a chain only when locations truly price differently (the critical signal, not absolute);
  then they are separate stores that share a brand.
- **Build:** everything eventually, in the stages below.
- **Alerts:** onboarding email alerts are fine. But every new store's SKUs get a **pre-onboarding link audit**
  so `sku_links.json` already groups them on the day the store goes live (§5).
- **Small scrape** = stores that drop allocated bottles at random (Springbank). Whisky Drop moves to small
  (owner intel: it drops Springbank).

## 2. Store list
Source: `audit/store_hunt/round5-candidate-eval.md` (per-store interest buckets, liveness, staleness,
chains; regenerate with `audit/store_hunt/r5/candidate_eval.py`) and `audit/store_hunt/round5-rechecks.md`
(2026-10-16 rechecks). Of 185 stores evaluated: v1 kept 64 INCLUDE + 2 JUDGE-IN. **v2 re-admitted 36 of v1's
95 DROP-BORING** (section "Re-assessment v2" of the eval file; `r5/candidate_eval_v2.py`). Together that
makes **~82 new store keys** after chain merges (the waves in §3); 11 HOLD and 5 DROP-STALE (§9); 59 still
dropped (≥ ~90% mainstream even with sold-out bottles counted: Jimmy's 177, Buy Buy, Liquor Box, Beer Shak,
Kettle Valley …); 3 OUT; 8 with no rows (blocked / locked / Platina).

Interest = "rare" (ALLOC / INDIE / ≥ 25 yo / vintage) and "notable" (any bucket) distinct products,
name-based. v1 counted in-stock only, with narrow lists and a "% of catalog" rule. The owner's Liquorano spot
check (Bowmore Vault, Blanton's, Indri CS, Tale of Ice Cream, Paul John, Craigellachie) showed that this
under-counted. **v2** widens the lists, counts sold-out listings too (evidence the store gets such bottles; but
OOS rows carry no date, and gulp / iOrders / StoreRav / Instacart expose none), uses absolute counts, and
applies a cost-aware bar on rare / notable, in stock + OOS: BC Barnet ≥ 2 / ≥ 8; AB Barnet, Shopify, Woo, gulp
≥ 4 / ≥ 15; custom adapter ≥ 6 / ≥ 30. **Owner chose to admit all 36**, including 19 that pass only on 18–24 yo
standard bottlings and BC craft gins.

**Chain verdicts** (share of products carried by ≥ 2 locations with an identical price):

| Chain | Identical price | Verdict | Union strict |
|---|---|---|---|
| Mid Island Co-op (Barnet 501 Berkeys, 398 Parksville, 481 Crossroads, 402 Departure Bay, 500 Nicol) | 96% | ONE store | 311 |
| Angry Otter (Barnet 697, 684, 680, 690, 701, 681, 696, 702, 698, 703, 693, 704, 699, 683) | 85% (37 of 43 pairs ≥ 90%) | ONE store (borderline; owner may overrule) | 367 |
| Neighbourhood Liquor (Barnet 354 Langley LW, 53 Port Moody, 366 Kanaka, 90 Maple Ridge, 673 41st & Main, 518 Lougheed; NOT its Woo site, whose stock view disagrees) | 99% | ONE store (v2 re-admit) | 88 |
| 5 Vines ×5 | 26% | SPLIT: 5 stores | — |
| ARC sister shops vs tracked Harvey Ave 644 | 10% (same-day 632 vs 644: 18%) | SPLIT: new keys; `arc` stays 644 | — |
| Berezan (gulp), MLS ×2, West Coast Liquor ×2, Metro, Nesters / Northgate / Landing, Urban / Twisted / Public, iOrders | 0–40% | SPLIT | — |
| Legacy Liquor AB vs tracked `legacyliquor` (BC) | 3% | unrelated stores; new key | — |

- Berezan Langley South (Barnet 47) and Berezan WB (gulp) are the SAME store (100% identical prices once gulp
  is ×1.15): track it once, via Barnet 47.
- Gulp prices read ~15% below Barnet's for the same product (BC's 5% GST + 10% liquor PST = 15%, so one
  platform is probably tax-in). In Wave 5, check which basis the tracked BC stores use (Barnet stores,
  `legacyliquor` on gulp, BCL) and store new gulp prices on the same basis.
- Buy Buy: price comparison impossible (no sizes in names); DROP-BORING anyway.
- Calgary Co-op's chain storefront (`onlineshopping.coopwinespiritsbeer.com`, retailer 12350) vs the tracked
  `coop` (World of Whisky storefront, retailer 12351): compare prices in Wave 7, then merge or split.

## 3. Stages (the todo list)

### Stage 0: tracker fixes and quick wins (no new stores)
- [x] **0.1 Whisky Drop → small scrape.** Done 2026-10-16 (the Worker dispatches smalls with no store list, so
  `STORES_SMALL_DEFAULT` governs). Still to do after commit: check the first small run's `FAILED` line. Add `whiskydrop` to `STORES_SMALL_DEFAULT` in
  `.github/workflows/cron_tracker.yaml` and to the small-store list in CLAUDE.md §CI. Small runs use the VPN
  egress; Whisky Drop had 0 failures in the last 120 runs on direct egress, so check the first small run's
  `FAILED` line. It stays in big runs too (big = all stores).
- [x] **0.2 Co-op whisky gap (~380 untracked whiskies at World of Whisky).** Since commit 507f9015a1
  (2026-04-09), `src/stores/coop.js` scrapes only the Canadian / Bourbon / Scotch / American subjects of
  `n-whiskey-64174`. Missing: Irish 40, Japanese 21, Rye 55, plus 264 whiskies in no subject at all, among
  them the Co-op exclusive casks the owner saw on the shelf (Glenfarclas 15 Co-op 65th, G&M Tomatin 2007).
  Fix: one new category (`other-whisky`: `coopSlug: "n-whiskey-64174"`, no `coopSubject`) whose scan
  subtracts the ids of the 4 existing subjects (`fetchSubjectIds`). Existing DB files stay untouched.
  Detail: `audit/coop_wow/`. Code now; its new SKUs ship with Wave 1's pre-audit (§5).
  **Done 2026-10-16:** `other-whisky` = 782 − 402 = 380 in stock, 0 overlap; existing files untouched.
  Hide candidates for the pre-audit: Bridgeland Old Fashioned (cocktail), Prohibition Macvin (fortified wine),
  check Sortilege Prestige 7 yr (liqueur).
- [x] **0.3 RMWSB scotch gap** (done 2026-10-16: `scotch-whisky`, 70 in stock, 69 bare CSPC; whisky total
  56 + 70 = 126, the hunt's 169 included rum / gin; no other whisky sub-category exists; hide candidate
  `Decadent Drinks Whisky Tasting Event`, an event ticket): the hunt found 169 in stock vs 96 tracked (92 names absent, mostly scotch);
  `src/stores/rmwsb.js` scrapes `/liquor-spirits/whiskey/` only. Add the scotch category. Ships with
  Wave 1's pre-audit.
- [x] **0.4 Fee rows** (2026-10-16): the premise was wrong for the live DBs. No tracked DB file holds a fee /
  shipping / deposit row (Craft Cellars' 9 `fee` rows were in the hunt's raw Shopify pull, which the adapter
  already filters; grep hits were only Depth Charge rum and Fee Brothers bitters). `barnet_network.js` has no
  fee filter and ignores `available_for_sale`: add both in Wave 1 when the platform is touched anyway, and
  measure `available_for_sale` on the tracked Barnet stores first (it could flip listings to removed).
  Original note: Craft Cellars has 9 live `fee` rows in the DB; Barnet shops expose `Shipping Charge`
  (CHARGE FEE) rows. Filter both at the platform/adapter level, then check the tracked Barnet stores for
  existing fee rows.
- [x] **0.5 Hunt-file corrections** (2026-10-16: handoff text fixed; `strict_count.py` `MULTI_RE` already has
  `case of`): `yp2.py` does NOT skip cities already in its output (the handoff said it
  does); `barrelliquor.com` is a California shop, not Barrel Liquor (Peace River); `strict_count.py`
  `MULTI_RE` misses "case of N" (inflates International Liquor 717 → 600).

### Stage 1: staging harness (build once, reuse for every wave)
- [x] **1.1 Harness built** (2026-10-17): `bash tools/onboarding_stage.sh [--stage DIR] <staged db dirs or
  *.json>...` (default stage `audit/onboarding/stage/`; idempotent; `<stage>/work/` survives re-runs, put audit
  outputs there; refuses `.worktrees/data`). ~2 min. It rsyncs the worktree without `.git`, pulls the Release
  assets, overlays main's builders, rebuilds index + sku cache + rarity, re-encodes with the Release checkpoint
  (`LINKER_OUT_DIR=<stage>/work/linker_out`, already supported by `featurize.mjs` / `encode.py`) and asserts
  every SKU has a vector. First-seen is copied from the Release index (`FULL_HISTORY_INDEX=1` = the 15-min
  production git walk, read-only via `GIT_DIR`). Its last output block prints each audit tool's flag: `--root
  <stage>` for audit_new_listings / coverage_check / undecided_pairs / detect_sku_collisions /
  validate_proposal_skus; `DATA_WORKTREE=<stage>` for the rest; **a bare run silently reads `.worktrees/data`**,
  and L4's `apply_audit_proposal --root` must point at the REAL worktree. Gotchas: `git pull` the data worktree
  first (13 h behind CI → 1.2k rows differ; the script WARNs); it copies uncommitted links / collisions / hidden
  edits but skips untracked `data/db` files; `auto_link_classify --since` counts days from stage time, so re-stage
  a stale stage; OOS wave rows have no first-seen and are never L1 anchors; `auto_link_classify --dry-run` only
  prints to stdout (a `--out` flag would help). Not chmod +x yet.
- [x] **1.2 Absent link endpoints are harmless** (2026-10-16, proven by running every consumer on injected links /
  ignores in `audit/onboarding/stage1/absent/`; production already has 915 link and 39 ignore endpoints absent
  from `index.json`). No code change needed. Rules for the pre-audit:
  - `validate_proposal_skus.js` must run against the STAGED catalog: it knows an endpoint only in the literal
    form written and skips `ignores[]`; `--fix` rewrites bare → `id:` only when the `id:` form is known.
    `apply_audit_proposal.js` never consults the catalog and writes endpoints verbatim.
  - Write endpoints in the form the adapter emits. A bare sku of 7+ digits in a db row becomes `u:<hash>`
    (`normalizeSkuKey`), so adapters must emit `id:N` / `upc:N` for store-internal numbers; 6-digit CSPCs stay
    bare. Bare and `id:` link forms fold to one key.
  - A pre-written ignore holds at go-live (tested: without it CI would auto-link the pair at 0.99).
  - New SKUs have no embedding until CI's re-encode, and the GBT's missing-embedding branch keeps them below
    the bar, so CI will not auto-link them in the very first run; the run after can.
  - A link to an absent sku that sorts lower flips the group's canonical key at once (real before `upc:`, then
    numeric ascending): share-page urls, `rarity.json` keys and the pack's `sku` move before go-live. Same as
    any CI link today; noted, not a blocker.
- [x] **1.6 Readers that swallow links-file errors** (DONE 2026-11-06, `audit/onboarding/fixes/REPORT.md`) (found by 1.2; breaks the CLAUDE.md rule):
  `featurize.mjs::buildEnv`, `build_common_listings.js::loadSkuMapOrNull`, `sku_map.js::tryReadJson` fall back
  to empty on a read error. In CI an empty links set would make `auto_link_classify` re-propose already-linked
  pairs. Fix: throw unless the file is legitimately absent. Touches CI-critical code: run the Node import sweep
  and one `auto_link_classify --dry-run` after.
- [x] **1.3 Dry-run on Stage 0's 450 SKUs** (2026-10-17): L1 `DATA_WORKTREE=<stage> node
  tools/auto_link_classify.mjs --dry-run --since 1 --top 10` (5 s): all 450 are anchors; **365 above-bar pairs**
  (362 new↔old, 3 new↔new) over 158 wave SKUs (174 at ≥ 0.99, 135 at 0.97–0.99, 56 at 0.95–0.97). 61 wave SKUs
  already live elsewhere under the same sku (59 of RMWSB's 70). Saved: `audit/onboarding/stage0/l1/
  dryrun_pairs.json` (+ stdout). L2 smoke tests all accept the stage (audit_new_listings 2 s, classical 96 s →
  231 pairs, coverage_check). These 365 pairs + the L2 union are Wave 1's pre-audit input for Co-op / RMWSB.
- [x] **1.4 Store-count limits** (2026-10-16). Email cap raised: `~/spirit-tracker-api/src/validate.ts`
  `MAX_STORE_IDS = 256`, dedupe, then a loud 400 error over the cap (was a silent `.slice(0, 64)`); the client
  mirror `viz/app/cloud.js` (same silent 64) now throws over 256 too. Both uncommitted; either deploy order is
  safe, but the worker must be live before any wave pushes the store count past 64. Storage is KV JSON (no D1,
  no count limit); the worker has no store list, region map, logo or colour (it prints the pack's `storeLabel`).
  Still silent in the worker: `MAX_RULES = 50`, pack `eventsIn.slice(0, 50000)` (a huge GLOBAL_NEW burst
  could hit it). `tsc --noEmit` has 4 errors, all pre-existing on HEAD.
- [ ] **1.5 Viz at 100+ stores** (report-only findings from 1.4, ranked; none fixed yet; FOLDED INTO §5b, the
  pre-go-live UI stage, owner 2026-10-21):
  1. HIGH `index.json` is 16.3 MB for 35.2k listings and every page loads it; +~20k listings ≈ 25 MB. Slim
     per-listing fields or split by region before the bigger waves.
  2. HIGH one store missing from `stores.js` (or whose adapter `name` does not normalize to its id / an alias)
     makes `isBcStoreLabel` throw and kills the item chart for every product it carries. **Check built
     2026-10-20:** `tools/check_store_registry.mjs` (hand-run, §4 step 2 gate; also flags alias collisions = item 7).
     Not in CI yet: wiring it into `pages.yaml` before deploy is the owner's call.
  3. MED item chart: busiest product has 29 live stores today; at 130 stores expect 55–100 lines. The
     Summary-default rule `item_page.js:1324` (`storesEver >= 10`) would then cover most items, against the
     owner ruling: scale it (e.g. 20, or a share of stores).
  4. MED colours: 36 hand-picked, 20 pairs closer than ΔE 20; fallback `PALETTE` (30) wraps
     (`storeColors.js:93,114`). Pick new colours by ΔE against all existing ones.
  5. MED store-set selector (`components/store_set_selector.js:44-62,111-116`): city chips wrap with no cap
     and 130 flat checkboxes have no search box. Settings renders one full selector per alert rule
     (`settings_page.js:492`, re-rendered on every change :943): build lazily.
  6. MED `stats_chart.js:111-129` "all" group draws one dataset per store (~130 lines).
  7. MED `stores.js:453-458` alias / id / label collisions silently overwrite: throw at module init.
  8. LOW region / city presets are snapshotted into concrete `storeIds` (`settings_page.js:677`), so a "BC"
     alert rule never gains new BC stores (only `useMyStores` is live): tell the owner per wave, or add live
     region filters to the worker. `stores_page.js:24` logos lack `loading="lazy"`; 17 logos hotlinked.
     Text "36 liquor stores" in `viz/manifest.webmanifest:4` and `src/CLAUDE.md`.

### Waves (Stages 2–8)
Each wave = §4 per-store pipeline → §5 pre-audit → §6 go-live → §8 measure. Order: cheapest code and cheapest
linking first. Crown Cellars is the single most valuable store; pull Wave 6 forward if the owner prefers
value-first. Columns: strict distinct in stock; rare / notable; ★ = small-scrape trial candidate (§7).
Shop ids, hosts and the full bucket breakdown: `round5-candidate-eval.md`.

#### Stage 2: Wave 1a, BC Barnet (config-only; CSPC keys, so most links are free)
- [x] **2.0 Barnet platform upgrade** (2026-10-17, staged-verified in `audit/onboarding/wave1/platform/`):
  - `src/platforms/barnet_network.js` rewritten: completeness re-sweep lifted from ARC (fired for real at Mid
    Island shops 481 / 500 / 501), stagnation counts unique ids, chain merge (`locations: [{host, shopId,
    category?}]`; in stock if any location has it; price = LOWEST in-stock price (owner 2026-10-21; was majority); **url pinned to
    the url the sku already holds in the DB**, new sku → first in-stock location in config order; reversing
    the order gave 0 churn; cost: a delisted pinned location leaves a dead link). Any failed page throws.
  - Fee rows: `src/utils/barnet.js::barnetIsNonProduct` on group / category names (SERVICE, CHARGE FEE, DELIVERY,
    DEPOSIT, GIFTCARD, COUPON, DONATIONS, `SPIRITS|CHARGES` …): 617 hits over 466k rows, 0 false positives, 0 on
    tracked rows. Applies to arc / vintage too.
  - `available_for_sale`: already honoured by `barnetIsInStock`; 0 flips on tracked stores. No change.
  - `src/utils/barnet_spirits.js::barnetSpiritKind(row)` classifies generic buckets (whisky / rum / gin / null).
  - Tracked-store staged diff: 3 genuine sellouts + 3 genuine price moves, nothing else.
  - John B: new `other` category over the LIQUOR|LIQUOR bucket, 525 → 605 live (Amrut ×7, Caol Ila 30 …); small
    leakage of flavoured / RTD rum names (Lamb's Palm Breeze, Bacardi Limon): hide in the pre-audit.
  - **Mid Island Co-op adapter written** (`src/stores/midislandcoop.js`, registered): 351 live (216 whisky, 70 rum,
    65 gin), 0 `u:`, 278 s. Parksville 398 collapsed 4,744 → 171 rows and Departure Bay 402 1,442 → 1 since
    2026-10-09; only Berkeys / Crossroads / Nicol really feed it. Hosts `*.midislandliquor.crs` (resolve publicly
    today; a risk).
  - Rough edges for the adapter writers: `category` = group_name, exact and case-sensitive (Angry Otter has both
    `Spirit` and `SPIRIT`: pass an array). Neighbourhood is one `SPIRITS|Spirits` bucket and Angry Otter has
    generic buckets: classify with `barnetSpiritKind`. Cross-shop key is cspcid (none missing in W/R/G at the
    shops sampled). Some shops return OOS rows (Beacon 96). **Berezan 47's product host
    `langleysouth.berezanhg.com` does not resolve** (ENOTFOUND); `barnetnetwork.com/api/shop/47` works only
    without a category. Only the merged chain total is mass-removal guarded: consider a per-location minimum.
  - **Run-time decision for the owner:** all `barnetnetwork.com` traffic serializes at 2.5 s / request; Angry
    Otter ≈ 430 pages ≈ 18 min, Neighbourhood ≈ 222 pages ≈ 9 min, i.e. ~27 min on one host per big run (today's
    big run is 18–24 min). `ctx.http.setHostInterval(host, ms)` exists, unused.
**Wave 1a adapters (2026-10-20, `audit/onboarding/wave1/w1a/REPORT.md`):** `[~]` = adapter written + registered +
first staged scrape clean (`u:` 0, dup urls 0, fee rows 0, 3 spot checks/store OK; stage `w1a/stage/`). Still open per
store: `stores.js` metadata (11 need an alias, listed in the report), the second scrape ≥ 3 h later, pre-audit.
Raw live counts run +14..+48% over strict (sizes counted separately, flavoured kept); size-collapsed they land within
−2..+13%. Own hosts scrape in parallel; the slowest is The Landing (~50 pages, ~2.5 min). Hide candidates (83
heuristic rows, review): `w1a/hide_candidates.tsv`. `barnetSpiritKind` misses EMPRESS gins, SHELTER POINT, BUMBU,
CAPT MORGAN, FIREBALL, Legend Wyatt in generic buckets: fixed by the classifier fold (Current position step 1).
**Wave 1 chains (2026-10-20, `audit/onboarding/wave1/chains/REPORT.md`):** both scraped in one staged process, 0
failures, 0 `u:`. **barnetnetwork.com run-time decision made:** no own hosts exist, page size is fixed at 15, so the
lever is pacing: new store field `hostIntervalMs` (wired in `src/main.js`; applies to `host` + every
`locations[].host`, throws on conflicting values) = 500 on both chains, tolerance-tested (605 requests, all 200).
Both chains 771 pages: ~38 min at the default → 10.5 min measured. Tracked Barnet stores byte-identical (newdistrict
before/after). Risk: CI egress (Azure / VPN) may be throttled where home was not: watch the first big run for
OVERLOAD / 429 on barnetnetwork.com. Its wider classifier (distillery / brand names, whisky recall 75% →
95.6%) is now folded into `barnet_spirits.js` for every Barnet store. Open items it raised: per-location chain guard (proposal in the report); 9 more small AO shops (owner: add?).
Includes Stage 0.2 / 0.3's new Co-op and RMWSB listings in its pre-audit. New code: a multi-location merge
(one store key over several Barnet shop ids) for Mid Island Co-op, Angry Otter and Neighbourhood (Wave 1b).
- [~] John B (Coquitlam) 541, 37/108 ★ → `johnb`, 613 live (scrape A); generic LIQUOR bucket captured by its `other`
  category; metadata checked session 5 (stores.js entry, logo 169 px, city vancouver, registry OK); its 2026-10-09
  test DBs deleted from the data worktree (owner OK). GIFT PACKS (13 rows) not fetched (owner: indifferent).
- [~] Beacon Landing (Sidney, 290) 282, 20/69 ★ → `beaconlanding`, 335 live
- [~] Burrard (Vancouver, 91) 176, 8/55 → `burrard`, 207 live, barnetnetwork.com (no own host)
- [~] Nesters (Whistler, 578) 188, 9/40 → `nesters`, 215 live
- [~] The Landing (Nanaimo, 304) 183, 6/32 → `thelanding`, 209 live
- [~] Northgate (Nanaimo, 180) 184, 1/23 → `northgate`, 242 live, barnetnetwork.com; **dead product urls** (feed points at NXDOMAIN `store.northgatelrs.ca`; `barnetnetwork.com/shop/180/products/<id>-<slug>` works): needs a url-host rewrite before go-live, or hold it
- [~] Value On (Vancouver, 11) 240, 3/43 → `valueon`, 289 live
- [~] Urban (Kelowna, 327) 206, 5/30 → `urbanliquor`, 275 live
- [~] Twisted (Kamloops, 634) 199, 0/24 → `twistedspirits`, 266 live
- [~] Public (Kelowna, 385) 181, 1/29 → `publicliquor`, 249 live
- [~] TBC (Lake Country, 421) 269, 2/26 → `tbcliquor`, 354 live
- [~] Cook St. (Victoria, 404) 112, 2/22 → `cookstliquor`, 130 live
- [~] Sutton Place (Vancouver, 124) 64, 1/13 → `suttonplace`, 77 live
- [~] Fox & Hounds (Aldergrove, 63) 161, 3/16 → `foxandhounds`, 239 live
- [→] Berezan Langley South (Langley, 47) 157, 3/14: **moved to Wave 5** (owner 2026-10-20): Barnet host dead; track it as gulp WB
- [~] ARC Vernon Square (Vernon, 754) 232, 6/31 → `arcvernonsquare`, 297 live (separate from `arc`)
- [~] ARC Guisachan (Kelowna, 630) 210, 1/33 → `arcguisachan`, 257 live
- [~] Mid Island Co-op: ONE key over 5 shops; adapter done (2.0), 351 live; needs metadata, checks, pre-audit
- [~] Angry Otter → `angryotter`, ONE key over 16 shops, 859 live (610/127/122), barnetnetwork.com (no own hosts exist)

#### Stage 2b: Wave 1b, BC Barnet v2 re-admits (same pipeline; rare / notable as in stock + OOS)
**Wave 1b adapters (2026-10-20, `audit/onboarding/wave1/w1b/REPORT.md`):** all 13 written, registered, first staged
scrape clean (`u:` 0 except 2 ARC Revelstoke `id:` rows whose cspcid is a UPC; 39/39 spot checks; stage `w1b/stage/`).
Six on barnetnetwork.com (no own host found). 9 of 13 shops return sold-out rows (dropped by `barnetItemToTracked`).
**Price basis:** the tracker records `net_price`; at Hope, Cheers, Select and w1a's Beacon `sale_price` = net × 1.15
(tax?), elsewhere they are equal; Beacon's net tracks other shops. Settle with Wave 5's gulp ×1.15 question.
- [~] Neighbourhood Liquor → `neighbourhood`, ONE key over 6 shops, 370 live (232/87/51), barnetnetwork.com
- [~] 10th On Central (Prince George, 717) 202, 4+0 / 17+0 → `tenthoncentral`, 308 live, barnetnetwork.com
- [~] Drinks 4 Less (Burnaby, 763) 137, 1+4 / 14+24 → `drinks4less`, 192 live, barnetnetwork.com
- [~] King Edward (Port Alberni, 576) 114, 2+0 / 10+0 → `kingedward`, 175 live, barnetnetwork.com
- [~] Langley Liquor Store (Langley, 42) 103, 1+0 / 8+0 → `langleyliquorstore`, 123 live; recall −24% until the classifier fold
- [~] ARC Revelstoke (645) 100, 0 / 10 → `arcrevelstoke`, 137 live
- [~] Brentwood Liquor Peninsula Co-op (Brentwood Bay, 660) 97, 0 / 14+5 → `brentwoodcoop`, 132 live, barnetnetwork.com
- [~] Cheers Liquor (Revelstoke, 132) 91, 0 / 8 → `cheersliquor`, 116 live; recall −11% until the classifier fold
- [~] Hope Liquor (Hope, 766) 75, 0 / 9+8 → `hopeliquor`, 103 live, barnetnetwork.com; barely moves (1% of rows in 10.5 d): recheck liveness
- [~] Logan's Liquor (492) 75, 0 / 6+5 → `logansliquor`, 105 live
- [~] Select Liquor (129) 71, 0+4 / 2+13 → `selectliquor`, 123 live
- [~] Liquor Mart (352) 52, 0 / 2+6 → `liquormart`, 57 live; recall −18% until the classifier fold; barely moves: recheck
- [~] Sapperton (New Westminster, 452) 41, 0 / 7+2 → `sappertonliquor`, 58 live, barnetnetwork.com
- [~] Borden St. (642) 33, 0 / 3+6 → `bordenstliquor`, 48 live

#### Stage 3: Wave 2, AB Barnet (config-only)
**BUILT (session 5, `audit/onboarding/wave2/REPORT.md`):** 10 keys (`fivevines{vicpark,wildwood,westmarket,mahogany,
bridgeland}`, `bklwinemerchants`, `baseline`, `liquoronmcleod`, `petris`, `citycellars`), staged twice clean, 2,328
live W/R/G, `u:` 0. AB Barnet emits real CSPCs (links mostly free). Price net everywhere (McLeod's shelf is ×1.05
GST-in; we record pre-tax). Baseline has 3 real sku collisions (pre-audit L3). City Cellars' own domain is dead →
`itemUrl` rewrite. Open: a 6th 5 Vines shop (Shawnessy) was never crawled (owner: add?). Needs metadata (8 aliases).
- [ ] Petris (Lethbridge, 716) 435, 8/49
- [ ] 5 Vines Vic Park (392) 225, 17/47 · Wildwood (529) 225, 15/55 · West Market (620) 265, 8/46 ·
  Mahogany (399) 185, 10/40 · Bridgeland (608) 161, 5/27: five keys (SPLIT)
- [ ] BKL Wine Merchants (Calgary, 623) 51, 9/20
- [ ] Baseline (Sherwood Park, 429) 120, 7/24
- [ ] Liquor On McLeod (Spruce Grove, 520) 157, 3/19
- [ ] City Cellars (Edmonton, 540) 131, 0 / 15 (v2)

#### Stage 4: Wave 3, Shopify (`src/platforms/shopify_collection.js`)
**BUILT 13 of 13 (session 5, `audit/onboarding/wave3/REPORT.md`):** `borderlinebottles`, `legacyliquorab`,
`liquorexoutlet`, `horsemanliquor`, `southparkliquor`, `parksideliquor`, `tagliquor`, `1933liquorco`, `liquorbarrel`,
`marketwines`, `francosliquor`, `argyllliquorlink`, `sundanceliquor`; ~4,950 live W/R/G; 2nd pass only 7 min later (a
≥ 3 h re-scrape is still owed). Prices: 8 pre-tax by Shopify's "Taxes calculated at checkout"; the rest shown;
Liquor Barrel includes container deposit. Weak `u:`: Legacy AB 65%, Borderline 16%. Watch: **Horseman's POS re-creates
products every few days** (possible url churn); Argyll needs an empty Accept-Language (adapter wraps http); Liquor
Barrel has a title-word fallback (owner may drop); Borderline / Liquor Barrel have no real stock signal. Platform
wants: `collectionHandles` + cache, 13-digit ids → `id:`. Hide list `wave3/hide_candidates.csv` (146 heuristic rows).
- [ ] Borderline Bottles (Lloydminster) 1,408, 195/491. Stock never moves but the catalog is maintained (re-created
  2026-08-03); every listing reads "available", so in-stock claims are weak. Biggest linking load of the wave.
- [ ] Legacy Liquor AB (Calgary) 521, 34/136 ★: new key, not `legacyliquor`
- [ ] Liquor Ex Outlet (St. Albert) 333, 14/40 ★ (Pappy 12/20, Redbreast 21)
- [ ] Horseman (Airdrie) 332, 15/60 (`updated_at` bulk-stamped: useless)
- [ ] South Park (Stony Plain) 381, 8/47
- [ ] Parkside (Lethbridge) 259, 3/28
- [ ] TAG Liquor (Langley, BC) 191, 12/39 ★
- [ ] 1933 Liquor Co (Vancouver, BC) 196, 7/47
- [ ] Liquor Barrel (Edmonton) 163, 3/16 (availability never moves; catalog maintained)
- [ ] Market Wines (Calgary) 30, 3/6: JUDGE-IN
- [ ] v2: Franco's (BC) 81, 2+15 / 19+46 · Argyll Liquor Link (Edmonton) 89, 0+9 / 12+21 · Sundance (BC) 143,
  2+0 / 16+9

#### Stage 5: Wave 4, WooCommerce (`src/platforms/woocommerce_store_api.js`)
**BUILT 7 of 8 (session 5, `audit/onboarding/wave4/REPORT.md`):** `crestwood`, `hintonliquor`, `wowliquor`, `bin104`,
`shopnsave`, `everywinespirits`, `greenrock`; staged twice clean. Liquor Baron NOT built (Cloudflare managed challenge;
→ §9 recheck). Weak SKUs: Shop N Save 100% `u:`, Wow 66% `u:` (hand-typed UPCs) → linking load. Price: Greenrock
pre-tax by its own "Excl Tax" text; the rest shown (ambiguous; Bin 104 claims tax-in). **Platform follow-ups:**
(a) the Woo platform promotes the POST ID to `id:<post id>` when sku is empty and zero-pads ≤ 6 digits into FAKE CSPCs:
DONE 2026-10-30: platform option `skuFromPostId: false` (the guard file is gone); live stores checked, only Sierra
affected (re-key + migrate, see Current position); (b) `upc:` branch; (c) `allowProduct(it, raw)`; (d) forced-HTML mode
(Greenrock, Bin 104 have bespoke scans). Hide list `wave4/hide_candidates.tsv`.
- [ ] Crestwood (Edmonton) 296, 29/98 ★ (Octomore; OOS hidden, so a sellout = a removal)
- [ ] Hinton Liquor (Hinton) 372, 7/34
- [ ] Liquor Baron (Airdrie / Cochrane; one storefront) 344, 3/44
- [ ] Wow Liquor (Edmonton) 274, 9/30 ★
- [ ] Bin 104 (Edmonton) 147, 5/20
- [ ] Shop N Save (Calgary / Brooks) 150, 10/31
- [ ] Every Wine & Spirits (Banff / Canmore; one storefront) 154, 16/56 ★
- [ ] Greenrock (Nanaimo, BC) 303, 10/69

#### Stage 6: Wave 5, gulp (BC)
First extract a shared gulp module from `src/stores/legacyliquor.js` (same schema; per-client host +
storeId; endpoints in `audit/store_hunt/platforms_work/`), and settle the ×1.15 price question (§2).
- [ ] Clayton (Surrey) 220, 8/40
- [ ] My Liquor Store BR 177, 7/55 · CT 183, 4/31 (two keys)
- [ ] West Coast Liquor Fraser 229, 3/37 · Kerrisdale 194, 2/31 (two keys)
- [ ] Berezan Langley South via gulp WB 156, 3/15 (moved from Wave 1a; its Barnet shop 47 host is dead; same store)

#### Stage 7: Wave 6, Crown Cellars + Platina (one Typesense backend)
- [x] (BUILT 2026-11-06, `audit/onboarding/wave6/REPORT.md`, key `thecrowncellars`) The Crown Cellars (Calgary) 1,956, 312/643 ★: the best whisky store found; the heaviest pre-audit
  (219 indie bottlings, many not carried elsewhere)
- [x] (NOT BUILT 2026-11-06: duplicate of Crown, same backend and prices; `docs/dropped-stores.md`) Platina (Calgary): measure its full count inside the adapter (3,900 search hits; 133/134 sampled in
  stock); include it if it clears the bar

#### Stage 8: Wave 7, small custom platforms
- [ ] Liquor Bank (Calgary, AllValue) 179, 56/102 ★ (Kilkerran 12, Hibiki 21, Ardbeg 25)
- [ ] Abasand (Fort McMurray, Ecwid; the API cluster host comes from `app.ecwid.com/script.js`) 272, 12/35
- [ ] Wix module ×3: Mixtale (Edmonton) 142, 6/28 · Downtown Liquor (Edmonton) 119, 5/23 · Maco (Okotoks) 135,
  4/14
- [ ] Calgary Co-op chain storefront (Instacart, reuse `coop.js`) 234, 11/46 ★: merge into `coop` or split (§2)
- [ ] deVine Wines (Edmonton; platform "devine", check) 59, 5/15
- [ ] Evolution Liquor (Edmonton, iOrders 5014) 307, 3/24 (stock never moves; catalog maintained)
- [ ] StoreRav Liquor 23 (Edmonton) 354, 3/27 (stock never moves; catalog maintained)
- [ ] v2: Liquorano BUILT 2026-11-06 (`wave6/REPORT.md`, key `liquorano`, shares `src/platforms/ajax_catalog.js` with Crown); Always still to build. Liquorano (AB, own platform) 212, 2+2 / 29+7 · Always Liquor (AB, platform "always") 102, 4+2 / 13+12

## 4. Per-store pipeline (every store in every wave)
1. **Adapter / config.** Barnet: `src/platforms/barnet_network.js`, `sortBy: "name_asc"` (LIMIT/OFFSET
   tie-swap), honour `available_for_sale`, and filter fee rows. Shopify / Woo: the platform modules,
   filtering fee/deposit rows. A chain (§1) = one store key whose scan runs every location and merges by sku:
   in stock if any location has it, price from the chain's agreed price, url from a location that has it.
   Store keys must not clash with existing ones (Legacy Liquor AB ≠ tracked `legacyliquor`) and must be
   `[a-z0-9]+` (no `_` / `-`: db filenames split on `_`, the worker's `stores` PUT rejects others). Key =
   adapter `key` = viz `id` = db filename prefix = email pack `storeId`. Adapter needs `region: "BC"|"AB"`.
   Register in `src/stores/index.js` (require + `createStores()` array).
2. **Metadata.** A `viz/app/stores.js` entry (id, label, region, a colour distinct from neighbours, logo saved
   LOCALLY under `viz/img/stores/<id>.<ext>`, since hotlinked logos rot; url; aliases), plus
   `CITY_BY_STORE` and `CITIES` if the city is new. Mandatory before the first deploy: `isBcStoreLabel`
   throws on an unknown label, and `normalizeStoreId(adapter.name)` must equal the id or one of its aliases
   (`johnb`: "John B Liquor" → `johnbliquor`, so it needs that alias). Small-run stores also go in
   `scripts/cron_setup.sh:26`. Optional: `STORE_DISPLAY_TIER` (`viz/app/catalog.js:11`), `STORE_MARKERS`
   (`scripts/audit_new_listings.js:477`). Pick a colour by ΔE against all existing ones (§1.5.4).
   **Gate:** `node tools/check_store_registry.mjs` exits 0 (adapter name → stores.js id = key, region, alias
   collisions, local logo present).
3. **Staged test scrape:** `DATA_DIR=<stage>/data/db REPORT_DIR=<stage>/reports node bin/tracker.js --stores
   <key>` with `data/sku_collisions.json` (+ links, auto links, hidden) at `<DATA_DIR>/..`; without REPORT_DIR
   reports land in the main checkout. NEVER scrape into `.worktrees/data`.
4. **Completeness + accuracy check** (Haiku, one store per report line):
   - in-stock W+R+G count vs the hunt's strict / raw count and vs the live site's category totals;
   - 10 random listings: name, price, url, image vs the live page; 3 OOS items flagged `removed`;
   - zero fee / deposit / shipping rows; sizes parsed; no duplicate urls;
   - SKU quality: share of `u:` synthetic SKUs (0 wherever the platform exposes a code), and the SKU set
     stable across two scrapes ≥ 3 h apart, because the pre-audit keys on these exact strings;
   - scrape wall time.
5. Into the wave's pre-audit (§5), then go-live (§6).

## 5. Pre-onboarding link audit (ONCE, over every wave: owner 2026-10-21)
Goal: on go-live day, every new SKU is already linked (or ignored) correctly, so CI's auto-linker has
nothing to do, and a `GLOBAL_NEW` alert fires only for products that are genuinely new to the market.

- **L0 Stage** (harness, Stage 1): copy `.worktrees/data` (185 MB) to `audit/onboarding/stage/data`, after
  first refreshing `index.json`, the skus tarball and `sku_embeddings.json` from their Release assets
  (CLAUDE.md §Link audits). Add the wave's staged DB files; run `build_viz_index.js` there. Re-encode with
  the SHIPPED checkpoint: `build_dataset.mjs` + `encode.py` write to the fixed `tools/linker_ml/out/`, so add
  an output-dir override (preferred) or back up `out/` first. Verify that local `out/model_ft` equals Release
  asset `model-ft-<MODEL_VERSION>`, or download it. Every audit tool then runs with `DATA_WORKTREE=<stage>`.
- **L1 What CI would do:** `auto_link_classify.mjs --dry-run --since <stage day>` in the stage. Haiku judges
  EVERY above-bar pair: right → link, wrong → **ignore**. An un-ignored wrong above-bar pair WILL be
  auto-linked by CI on go-live day.
- **L2 Whole-catalog undecided pass,** restricted to pairs with ≥ 1 new-wave SKU, INCLUDING new↔new pairs (a
  product carried only by new stores must still be linked between them). Candidate generation is the union
  of every generator (classical over name variants via `audit_classical_pairs.mjs`, GBT top-K, display-name
  `recommendSimilar`, embedding neighbours; see CLAUDE.md "Open (2026-10-13)") →
  `audit_undecided_pairs.js` batches → Haiku agents per `tools/audit_undecided_prompt.md`, high-value
  products first (ALLOC / OLD / INDIE), batches sequential. Coverage: `tools/audit_coverage_check.js`
  MISSING=0 for the wave's SKUs.
- **L3 Collisions:** `tools/detect_sku_collisions.mjs` over the staged index. A new listing that shares a sku
  with a different product (Barnet CSPC vs AB numbering, `id:` overlaps) needs a split in
  `data/sku_collisions.json` + `validate_sku_collisions.js` BEFORE go-live.
- **L4 Apply:** `merge_audit_proposals.js` → `validate_proposal_skus.js` against the STAGED catalog (the live
  one doesn't know the new SKUs) → `apply_audit_proposal.js --apply` into the REAL
  `.worktrees/data/data/sku_links.json` → the owner commits the data worktree before the next cron.
- Cost note: BC Barnet listings carry real CSPC codes, the same keys BCL and the tracked Barnet stores use,
  so most of their overlap links itself. The linking load sits in AB, Shopify, Woo, gulp and the custom
  adapters.

## 5b. UI for ~118 stores (owner 2026-10-21: after every wave is built and tested, before go-live)
The store count roughly triples (36 → ~118, most of them small shops in new towns), so the UI gets a pass before
launch. Work against a local preview of the FULL staged catalog (all waves' final staged DBs built into an index
via `tools/onboarding_stage.sh` + `viz/serve.js`), so every change is judged at real scale, phone width first.
Owner's asks: **better filtering, grouping, locations**. Start by grilling the owner on options (AskUserQuestion,
mockups), then build. Inputs:
- Stage 1.5's findings (above) are folded in here; its HIGH items are must-do (`index.json` size: ~16 MB today, +~20k
  listings; registry check in CI). MED: item-chart line count + Summary-default threshold, colours, store-set
  selector (search box, chip cap, lazy per-rule selectors in Settings), stats "all" group, alias collisions throw.
- Locations: CITIES today = vancouver, victoria, calgary, edmonton + kelowna, nanaimo, revelstoke (session 4). The
  later waves add many one-store towns (Lethbridge, Airdrie, St. Albert, Sherwood Park, Spruce Grove, Banff / Canmore,
  Hinton, Fort McMurray, Okotoks, Kamloops, Prince George …): decide city vs region-area grouping (e.g. Okanagan,
  Vancouver Island, Northern AB) and whether `#/stores` groups by region → area → store.
- Grouping / chains: chains merged into one key (Angry Otter, Mid Island, Neighbourhood) vs split chains (5 Vines ×5,
  MLS ×2, West Coast ×2, ARC sister shops): how they read in lists, the store-set selector and `#/stores`.
- Live presets: alert rules snapshot region/city presets into concrete `storeIds` (1.5 item 8), so existing "BC" rules
  would NOT gain the new stores at launch. **Owner: update `~/spirit-tracker-api` (it sends the emails) with live
  region / city filters**, resolved at send time like `useMyStores`; migrate snapshotted preset rules.
- **Data payload (owner idea: shard index / links / other big files by a hash scheme).** Measured 2026-10-21:
  `index.json` 16.5 MB raw / 2.1 MB gzip (35,460 rows; NOT in git, a Release asset, so sharding does not touch repo
  size); `sku_links.json` 2.3 MB / 0.47 MB gzip, ~80% of it the 54k ignores, which the viz loads (`api.js:86-104`)
  but no page uses; `recent.json` 2.75 MB. Field mix of index rows: img 22% + url 18% (long absolute urls), store +
  storeLabel + category + categoryLabel 24% (repeated per row), timestamps 16%. Hash shards help per-SKU pages (item,
  shortlist: today they load all 16.5 MB for one product) but not search (needs every row) or grouping (union-find
  needs the whole link graph), and ~8 deploys/day touch prices across most shards, so the PWA re-caches nearly all of
  them anyway. Recommended order: (1) ship a precomputed sku → canonical map (built where the build already
  canonicalizes), so the browser never loads links / ignores; (2) slim + dictionary-encode a browser index (store /
  category tables, url-prefix tables, day-number dates); (3) split by page need: a light search / list index plus
  details sharded by sku hash (item, shortlist, lazy card images); (4) keep full `index.json` for the Node tools
  (audit, collision tools read it). Parse time + memory on phones scale with RAW size, which is what ~3× stores grows.
- Copy and counts: "36 liquor stores" (`viz/manifest.webmanifest`, docs), `FAVOURITE_STORE_IDS` (§6 step 4).

## 6. Go-live (ONCE, all waves together: owner 2026-10-21)
1. Owner commits **data first** (links / ignores / collisions), then main (adapters, `stores.js`, logos).
2. First CI big run: the `FAILED(n)` line and the `[[FAILED-STORES]]` retry; each new store's live count vs
   its staged count; `auto_link_classify` output (≈ 0 new links on wave SKUs if L1 was complete); the email
   pack's market-new `GLOBAL_NEW` count vs the audit's expected count of truly new products; Release uploads
   OK (no `WARN: … Release upload failed`).
3. +48 h: flip-flop check on the new stores (Barnet page-boundary straddle; chain merge dropouts).
4. Owner: should any new store join `FAVOURITE_STORE_IDS`?
5. Docs in the same main commit: `src/CLAUDE.md` §"Stores Reference" (36-adapter table; add the wave's stores) and
   every "36 adapters / 36 liquor retailers" count (root `CLAUDE.md` intro, `src/CLAUDE.md`).

## 7. Small scrape
- 8 stores since 2026-11-24 (`whiskydrop`, then `maltsandgrains` by owner call after a missed Chichibu drop), via VPN,
  6 runs a day; re-measure the run time (was 9–12 min with 6 stores). Keep smalls under ~15 min.
- New stores start on BIG. A store is a small **candidate** when it carries ALLOC products AND shows live stock
  churn (eval column). Big runs are 12 h apart, so a drop that sells out in 3 h is invisible in big-run data;
  evidence therefore needs a **trial**: 14 days on small, then count ALLOC in-stock spells shorter than
  12 h. Keep the store on small if it has any, otherwise demote it.
- VPN egress can't be tested locally; the first trial run's `FAILED` line is the test.
- Optional: the same trial for currently tracked big stores the owner suspects.
- The eval's loose flag (live + ≥ 2 ALLOC) marks 43 stores, too many for small. Trial in this order, ≤ 4 at a
  time, each once its wave is live: Crown Cellars (55 ALLOC), Legacy AB (22), Liquor Bank (17), Crestwood
  (12), TAG (11), Liquor Ex Outlet (10), Beacon Landing (10), Calgary Co-op chain (9), Wow (8), Every Wine
  (8), then the rest of the ★ list by ALLOC count.

## 8. Measure after each wave
- Big-run duration (2026-10-16: 18–24 min including builds; tracker categories are serialized per host, so a
  shared API host (gulp, Typesense, Instacart) serializes those stores).
- Data-branch size: `gh api repos/brennanwilkes/spirit-tracker --jq '.size/1024'` (682 MiB on 2026-10-10,
  ~37 MiB/mo); re-forecast in `docs/data-branch-growth-mitigation.md`.
- Release asset sizes (index, skus tarball, embeddings scale with SKU count).
- Expected one-day step changes, to be noted rather than fixed: rarity tiers (more stores → more "common"), the
  `#/stats` `all` / `bc` / `ab` medians.

## 9. Not in any wave (recheck or human)
**Long-window recheck, on or after 2026-11-06.** Baselines: `bn_raw_d4`, gulp / iv snapshots from 2026-10-16. Rule:
ANY price / qty / added / removed change in the ~3-week window → INCLUDE into the matching platform wave;
none → DROP-STALE. Barnet and gulp expose no dates, so the window is the only evidence.
- [ ] 5 Vines Shawnessy (Calgary, Barnet): web catalog EMPTY on 2026-10-30 (`/api/shop/621/products` 0 items,
  filters `categories: []`); probably a new shop. Recheck: `node audit/onboarding/wave2/shawnessy/probe8.js`
  (non-empty `categories` = live). Build = copy `fivevinesmahogany.js` with host `shawnessy.5vines.com`, shopId `"621"`
  (account id; shop_id 271), key `fivevinesshawnessy`, alias `5vinesshawnessy`, city calgary. Owner already said add.
- [ ] HOLD (interesting, staleness unknown): Central City Bridgeview (gulp) 387, 25/72 · ARC Kelowna (Barnet
  632) 343, 54/126 · Sidney Cold Beer / Dickens (Barnet 488) 298, 6/52 · Coal Harbour (gulp) 165, 11/37 ·
  Marine Gateway (gulp) 147, 5/13 · 99 Liquor Link (iOrders 5013) 296 · New Happy (Woo) 266 · v2 re-admits
  that were FROZEN on 2026-10-16: Liquor Warehouse Prince George (Barnet 418; prices unlike the tracked
  `liquorwarehouse`) 172, 2+1 / 18+8 · Northwood (Barnet 666) 83 · Metro Brentwood Bay (Barnet 502) 116
- [ ] STALE but strong, worth one more look: Edgemont (Woo) 633, 87/180 (newest product 2024-12-02) ·
  International Liquor (Shopify) 717 raw / ~600, 126/262 (no spirit created since 2025-05-27)
- [ ] LightHouse Bay (Barnet 752) 413, 9/73: feed live, `available_for_sale=false` on every row; recheck monthly
- DROP-STALE (done): Signature, Team Liquor, 104 Liquor Bay.
- Locked: That's The Spirit (pre-launch), Imperial King, Liquor Valet. Barrel Liquor's real domain is unknown
  (barrelliquor.com is a California shop).
- Blocked, human needed: handoff §6 (DataDome / BottleCapps tenants, Cloudflare 403s, Wine-Searcher). Not
  captured online at all: Co-op World of Whisky's in-store-only casks (Bladnoch 1990 G&M, Tomatin 2001 PX,
  BenRiach 2005 Dark Rum, GlenAllachie 2007 PX, and Benromach 2008 / 2012 casks delisted online 2026-07-03).

- ~14:15 RESUME: spot sample 0 back (63 match / 18 unverifiable empty-shell barnetPOS stores) → FINDINGS.md. ONE Sonnet spot-fix agent launched on FINDINGS.md issues 1-8 (deVine url, gulp variant, stock flags, Angry Otter +$30, Sapperton skip, mylsbr 1.14L, verify 6 shell stores via API). Forecast 4.4-5.5% 5h. Meters before: 5h 34%, wk 14%. Generators still running (0 of 30 .done at 14:10). VPN run 50396559948 still in progress.
- ~14:40: spot-fix agent done (WCL url + Sapperton skip fixed; 18/18 shell-store rows verified). VPN run: Gull + Elbow fresh; Sherbrooke (403 everywhere, category url redirects home) + Everything Wine (CF challenge) still blocked → owner decision. Open: gulp qty buffer.
- ~14:50: blocked-store agent: Sherbrooke + Everything Wine have NO unblocked source (whole hosts behind CF managed challenge incl. wp-json/graphql/rest; owner browser also challenged at Sherbrooke). Recheck: GET sherbrookeliquor.com/wp-json/wc/store/v1/products?per_page=1. Owner decision pending: drop vs keep stale. Gulp qty buffer: example urls sent to owner.
- 2026-12-18 ~15:00: DROPPED sherbrooke + everythingwine (owner): adapters deleted + index lines, stores.js/logos kept, dropped-stores.md rows (recheck ~2027-02 / 2027-05). Registry 112 adapters 0 err. gulp qty rule stays qty>0 (owner examples: stock is at Burrard, tracked as mylsbr). LAUNCH_GIT_ADD needs: rm src/stores/{sherbrooke,everythingwine}.js.
- RESUME (pre-compact ~15:05): running = generators gens/run3.sh PAR=6 (bg task bqxp1sdx4, started 13:56, 0/30 .done at 14:30, ETA 15:30-16:30) + memory watchdog (bg bh1mxz4lj, log scratchpad/memwatch.log, alerts <3.5GB avail → TaskStop runner). Next when 30 .done: union (audit_coverage_check --union-out, MISSING 0) → filter new SKUs (gens/filter_new.js, work/new_skus.txt) → audit_undecided_pairs --union --compact → batches → quote Haiku judge cost → waves. Spot check DONE (FINDINGS.md). VPN fixed. UI done. Remaining launch items unchanged (hides apply, ~17 unsure hides, run_regress.sh, LAUNCH_GIT_ADD refresh for UI/logo/stats files, relax stage embed assert, CLAUDE.md updates: VPN fix, drops, gulp url tag path, Sapperton itemName).
- 14:37 generators: runner1 (bqxp1sdx4, run3.sh PAR=6) runs page/all only; GBT/emb jobs (g3,g5,g4.0-7; audit_new_listings.js = ~3.4 GB RSS EACH) claimed via "queued" .done markers and run ONE at a time by run5.sh (bg bkn40190v, HEAP 5000). A .done counts only if its content is "ok". Second 4-slot runner (run4.sh) tripped the watchdog at 3.4 GB avail → stopped. Watchdog bg b702gm1l9. ETA all ~17:30-18:30.
- 14:45 RESUME (pre-compact): owner OK to start token work while generators run. NEXT: (1) bad-link pass on new-store groups (no generators needed): build whole groups touched by new-store SKUs (precedent audit/recent-2026-12-18/build_groups.py + group_prompt.md + badlink_verdicts.jsonl), quote Haiku cost, launch (auto-go if ≲5% 5h), apply bad-link fixes to stage BEFORE miss waves. (2) miss waves on partial gens output (precedent audit/recent-2026-12-18/wave.sh dedupes judged keys) as page.*/all.* .done=ok arrive. (3) ask owner ~17 unsure hides (audit/onboarding/hide/judged.tsv call=unsure, 60 rows incl. superseded). (4) run_regress.sh, LAUNCH_GIT_ADD refresh, CLAUDE.md updates. Runners: bqxp1sdx4 (run3 PAR=6 page/all), bkn40190v (run5 serial g-jobs), watchdog b702gm1l9.
- 15:25 §5 BAD-LINK PASS: stage links have no new-store links yet, so new listings join groups only via shared codes. audit/onboarding/s5/badlinks/build_new.py -> new_groups.jsonl (3,664 groups, 10,177 new rows after skipping 10,239 exact-name matches) split nb00-12.jsonl, prompt.md; 13 Haiku judges launched (verdicts to collect into badlinks/verdicts.jsonl). Gens at 15:22: page.0-2, all.0-2, g3, g5, g4.0-2 ok.
- 15:40 §5 MISS WAVES: rule cuts approved by owner (cut.py: conflict except lone batch/cask/#, spirit type, price>4x -> [rule] ignores; top<0.3 -> skipped, undecided; 0 links in 41.9K past judged pairs per class). Plan = judge everything else in daily waves ~3-4% weekly, highest score first. Scripts audit/onboarding/s5/waves/{wave.sh,cut.py}. wA (gens page/all 0-2, g3, g5, g4.0-4): 6,861 auto-ignore (proposal-autoignore.json, needs validate --fix id: forms, NOT yet applied), 2,997 skipped, 14,936 judge in wA/j b1-b125; b1-b6 Haiku launched 15:40 (5h was 79%). 394 pairs deferred until stage index rebuild (bad-link splits). BAD-LINK PASS DONE: 112 collision entries in stage/data/sku_collisions.json (backup badlinks/sku_collisions.stage.before.json; make_splits.py reapplies to any data dir), 9 hides via judged.tsv s5-badlink rows (hide list 1,382). Regress run started 15:27 (bg).
- 15:45 RESUME (pre-compact): bg tasks = gens run3 (bqxp1sdx4) + run5 (bkn40190v), watchdog b702gm1l9, regress b6pq55xbi (then compare via audit/onboarding/rescrape/compare.py), autoignore dry-run bfyg5wfav, 6 Haiku judges on wA/j b1-b6 (each writes wA/j/bN.decisions.jsonl). NEXT: (1) validate_proposal_skus --fix on wA/proposal-autoignore.json (--root stage), dry-run, apply to stage. (2) when b1-b6 judged: collect like audit/oracle-2026-10-14/scripts/wave_collect.sh (copy judged pairs+decisions into wA/j_w1, audit_undecided_pairs.js --collect, review links/reviews, apply to stage). (3) after 5h reset (~18:25 PT) launch next ~3-4% weekly wave (b7+). (4) when all 30 gens .done=ok: rebuild stage index (onboarding_stage.sh index step), run targeted gens for split c: keys + the 394 deferred, then wave.sh wB etc. (5) at launch: make_splits.py + hides + applied proposals onto .worktrees/data.
- 15:45+ wA b1-b6 judged+collected (wA/j_w1: 692 link/1 ignore/27 review; 14/14 spot-check correct; cost 5h 79→85, wk 22→23). autoignore --fixed; apply of autoignore + j_w1 to stage running (bg bgck1ukgp; backup wA/sku_links.stage.before.json). b7-b12 Haiku judges launched; next collect into wA/j_w2.
- wA b7-b12 judged, collected wA/j_w2 (662 link/7 ignore/51 review; I downgraded b11 n93 JD 50ml mix-pack + n102 EH Taylor to review; dropped j_w1 Alberta Premium PET ignore). Apply j_w2 to stage after bgck1ukgp finishes. Next wave b13+ after 5h reset.
- 23:50Z RESUME (pre-compact): running = gens run3 (bqxp1sdx4) + run5 (bkn40190v) 17/30 ok, watchdog b702gm1l9, regress b6pq55xbi, stage apply bgck1ukgp (autoignore then j_w1; backup wA/sku_links.stage.before.json). NO agents running. NEXT: (a) when bgck1ukgp done: validate --fix + apply wA/j_w2/proposal-merged.json to stage. (b) after 5h reset ~18:25 PT: judge wA/j b13+ in 6-batch waves (prompt: "Read and follow wA/j/bN.prompt.md…", haiku), collect into wA/j_w3…, hand-check every ignore (permanent). (c) gens done → stage index rebuild, targeted gens (split c: keys + 394 deferred), wave.sh wB, prelabel, cut.py, judge. (d) Sonnet pass on review rows; final coverage check; regress compare; UI device pass; launch. Est total remaining ~40-45% weekly (wk 24% now). Owner may choose launch after wave A.
- 00:30Z RESUME: running = gens run3 (bqxp1sdx4; 18/30 ok, g-jobs all done; left page.5-9 all.3-9), regress NEW pass re-run (b427denuk; HEAD pass done, NEW had failed on highpointbws key, script fixed; compare reports_head vs reports_new after), stage apply j_w2 (bsrgq0zyt; 659 link/7 ign after 3 links moved to review for ignore conflicts Empress 119336 / Bridgeland 153511). Stage after autoignore+j_w1: 7190 links / 78946 ignores. watchdog b702gm1l9. NO agents. NEXT: after 5h reset ~18:25 PT judge wA/j b13-b18 (haiku, same brief) -> collect j_w3, hand-check ignores, validate --fix, apply.
- 02:45Z RESUME: gens 30/30 ok; regress clean (only 429s, rmwsb moved files); stage links after j_w2 = 7,631/78,953. Launching wave A b13-b18 (Haiku) -> collect j_w3. Then wB prep (index rebuild, c:/deferred gens, wave.sh wB, prelabel, cut.py).
- 03:30Z RESUME: wA b13-18 judged -> j_w3 (Glenlivet15 ignore->link, ElDorado gift + 11 transitive-conflict links -> review) applying with wB autoignore (bg bxwym6npv). wB built: 2193 to judge in wB/j b1-b19, 1559 autoignore, 1693 skipped, 368 deferred. Added split c:upc:087000007253:northernharvest (Wow) via badlinks/extra_collisions.json; KEY_RE + viz displaySku now accept c:upc:. Next: wA b19+.
- 03:15Z 12-19 RESUME (pre-compact): owner said NO MORE AGENTS this window and stop at 80% 5h (was 70%). All judging launched so far is DONE: wA b1-66, wB/j b1-12. Collected+hand-checked: wA j_w4 (b19-30), j_w5 (b31-42), j_w6 (b43-54, no flips), j_w7 (b55-66, no flips), wB/j_r1 (wB b1-12; 21 Mixtale rows dropped, 23 links/ignores moved to review by hand). Background chain bt2fglqi8 = waves/chain.sh: waits for the j_w4 loop, then per round loop.sh (conflict links -> review) + apply to stage, in order j_w4 j_w5 j_w6 j_w7 wB/j_r1; per-round apply.log; stops at first round that will not come clean. Stage before chain: 7,963 links / 80,556 ignores. Owner hid Mixtale "Whiskey & Rye" upc:028199283738 (added to hide/sku_hidden.proposed.json AND stage sku_hidden.json). LEFT TO JUDGE: wA b67-125 (low scores, ~95% ignore), wB/j b13-19; next window: 12-batch rounds, read meter first, stop at 80%. Review pile for the Sonnet pass = review[] of every round (incl. existing mixed groups: Bowmore 15/Darkest, 21yo/Sherry Cask, cask-strength mixes, honey-liqueur group, Wisers NHL). flip.py only flips IGNORES by row index; for links or after dropping rows, edit proposal-merged.json ops->review by (a,b) pair.
- 03:25Z 12-19: j_w4 loop stuck on 2 Bowmore-15/Darkest ignores vs the existing mixed group -> conflicts.py now also moves such ignores to review (done for j_w4). Chain rerun as bg bq6gfb6h7 (j_w4..j_w7, wB/j_r1). No agents running.
- 04:10Z 12-19: chain bq6gfb6h7 DONE clean: j_w4-j_w7 + wB/j_r1 applied to stage -> 8,545 links / 85,186 ignores. Nothing running. NEXT: TODO 2 (wA b67-125, wB b13-19), read meters first, owner go-ahead before agents.
- 18:00Z 12-19: round 8 launched (12 Haiku: wB b13-19 + wA b67-71). Plan: rounds of 12 through wA b125 (~5 rounds), stop at 80% 5h. Start meters 5h=3 wk=42.
- 18:10Z 12-19: wB fully judged; wB/j_r2 (b13-19) collected+hand-checked clean, applying. wA b67-107 judged; collecting as j_w8 (67-83) j_w9 (84-95) j_w10 (96-107) in bg b9xyif5t6; overrides pending in waves/handcheck_notes.txt (apply via flip.py / edit before chain). Round 12 (b108-119) judging. Left: b120-125. 5h=38 wk=48.
- 18:20Z 12-19: ALL judging done (wA b1-125, wB b1-19). Applied: wB/j_r2. Collected+hand-checked: wA j_w8 (67-83), j_w9 (84-95), j_w10 (96-107) (5 links + 11 ignores moved to review via unlink.py/flip.py). Collecting j_w11 (108-125) bg b4cp7mf63; then hand-check + chain j_w8..j_w11. 5h=51 wk=50.
- 18:30Z 12-19: j_w11 collected+hand-checked. Chain j_w8..j_w11 applying (bg bpnfzqins, ~40 min). After: (1) rv/build.py -> review-pile batches for the Sonnet pass (NEXT SESSION: forecast 27-33% 5h, 4-5% wk); (2) TODO3 deferred 762 pairs (wA+wB deferred.jsonl): rebuild stage index (onboarding_stage.sh seed path) then render + ~7 Haiku batches. handcheck_notes.txt still lists owner hide questions (baijiu b15:4, multi-dram b69:83, nameless gift packs) + Wow UPC 5391537391255 clash.
- 20:45Z 12-19 RESUME (pre-compact): NOTHING RUNNING. Stage = 8,566 links / 92,322 ignores (all of wA b1-125 + wB b1-19 applied). Stage index REBUILT with the 148 split listings (c: keys), first-seen seeded from work/index.pre-split.json; 3 main files cp-ed into stage (owner OK, rsync denied). Review pile built: waves/rv/b1-b12.pairs.jsonl (1,673 rows, built by rv/build.py; rows carry judge verdict+why and flag) -> Sonnet pass NEXT SESSION (forecast 27-33% 5h, 4-5% wk; needs a prompt rv/prompt.md: link/ignore/hide/owner verdicts, policy file, mixed-group notes; hand-check notes in waves/handcheck_notes.txt incl owner hide Qs: baijiu b15:4, multi-dram b69:83, nameless gift packs; Wow UPC 5391537391255 clash; Blantons Original vs Special Reserve). NEXT NOW: TODO3 deferred pairs: cat wA+wB deferred.jsonl -> dedupe/drop decided -> new wave dir wD: audit_undecided_pairs --root stage --union todo --compact (see wave.sh tail) -> cut.py-style batches/prompts (template audit/recent-2026-12-18/wA/p/rest/b1.prompt.md, see cut.py L33-42) -> ~7 Haiku judges -> round.sh/hand-check/chain. Helpers: hc.py (list links+non-high ignores), unlink.py (link->review), flip.py (ignore->review/link). Meters 5h=55 wk=51.
- 20:55Z 12-19: TODO3 DONE. wD (deferred split-group pairs: 516 unique -> 380 undecided -> 149 rule ignores, 65 <0.3 skipped, 166 judged in wD/j b1-2 -> round j_d1, hand-checked clean) applied to stage: 8,580 links / 92,581 ignores. New-store stats script: /tmp scratch newstats.py (79 stores, 24,327 visible listings: 86% same code, 8% audit links, 904 single-store products). Meters 5h=68 wk=53. NEXT: Sonnet pass over rv/ (rebuild rv/build.py first to include wD review rows), coverage check, UI pass, launch prep.
- 21:06Z 12-19: SONNET REVIEW PASS running. rv/ rebuilt (1,691 rows, 12 batches; old pile in rv/old). Prompt rv/prompt.tmpl.md -> rv/bN.prompt.md (verdicts link/ignore/mixed/hide/undecidable). b1-4 DONE (decisions in rv/bN.decisions.jsonl), b5-8 running, b9-12 AFTER 5h reset (~22:50Z; 4 Sonnet = ~12% 5h). Owner 12-19: hide baijiu (done, both hide lists) + Sierra "whisky gift pack boutique" (done); owner OK to use 5h past 80% this window. Wow UPC 5391537391255 = genuine Glendalough Rose, not a clash. TODO after all 12: collect (links/ignores -> proposal, round.sh-style loop), hides from hide rows (bottled cocktails/RTD, advent, DBTD sets = policy), MIXED groups list -> unlink/split pass (Crown Royal core group holds Northern Harvest Rye; Indri Trini/Three Wood/gift packs; Empress Indigo vs Cucumber Lemon; Malfy 20ml; GlenDronach vintages; High West Midwinter acts; Kilkerran HP batches; Edradour CS 5/6; Oban DE years; Adelphi Glenborrodale batches; Macallan DC30 case of 3; Strathcona vs Badland Seaberry gin).
- 21:08Z 12-19: rv b1-8 DONE (decisions files written, NOT yet collected/applied). 5h=94 -> STOPPED. b7 rows 57,58,110 set to IGNORE (owner: Wiser Special Blend and Deluxe are different products). NEXT window: launch rv b9-12 (4 Sonnet ~12% 5h), then collect all 12 (link/ignore -> proposal via round.sh-style collect + loop; hide rows -> hide lists per policy; mixed rows -> split/unlink pass), coverage check, UI pass, launch prep.
- 22:52Z 12-19: rv b9-12 launched (4 Sonnet), meters 5h=1 wk=58. Collector rv/collect.py <outDir> ready (link/ignore hi+med -> ops; low + price-only medium ignores -> review; mixed/hide/undecidable -> side files). Then round-style validate/loop/chain into stage.
- 23:40Z 12-19: rv all 12 judged + collected (rv/r1). greedy.py replaced slow loop (exact union-find conflict filter). Hand check moved 12 links to review. Applying 140 links / 393 ignores via chain.sh. +144 policy hides (RTD/advent/DBTD/liqueur/cream) to stage list, +95 to hide/sku_hidden.proposed.json; kept visible: OFTD rum, Copper Cork gin, Hudson Manhattan Rye, Old Forester 3x375, FC OF kits, Shelter/Mainland OF (ambiguous). NEXT: mixed-group fix pass from rv/r1/mixed.jsonl (93 rows).
- 23:50Z 12-19 RESUME (pre-compact): rv applying via chain.sh (bg b6eh8vj9g; backup rv/r1/sku_links.before.json; check rv/r1/apply.log for links/ignores). Deferred pairs RECORDED: docs/deferred-link-review.md + docs/deferred-link-pairs-2026-12.jsonl (1,129: 664 undecidable, 372 review, 93 mixed) — owner wants these discoverable; CLAUDE.md points there. NEXT: (3) mixed-group fix pass inline from rv/r1/mixed.jsonl (unlink/split wrong members; Bridgeland Espresso Martini now hidden); (4) audit_coverage_check MISSING 0; (5) UI device pass; (6) launch prep (dry run on .worktrees/data, LAUNCH_GIT_ADD.md incl. docs/deferred-*, CLAUDE.md). Owner: get as close to launch as possible this window. Meters 5h=20 wk=61. Open owner Qs: Shelter Old Fashioned (publicliquor), Mainland Old Fashioned Classic 1881 (arc) left visible.
- 01:20Z 12-20 LAUNCH-READY: rv applied (8,691/92,974); mixed-group pass (mix/proposal.json: 4 unlinks + 2 links; rest are same-code store collisions, documented); coverage final (audit/onboarding/s5/final): 44 never-seen pairs judged inline (42 ignores), remaining 2,461 low-score + 92 review + 2 undecidable appended to docs/deferred-link-pairs-2026-12.jsonl (3,684 rows). Hides +146 (baijiu misses, soju/shochu/makgeolli/sake, liqueurs, tequila/cognac/vodka, store price typos at Liquor Ex + Horseman) -> stage 1,218, proposed 1,527. Launch delta proposal audit/onboarding/s5/launch/proposal.json dry-run on live clean (23,017 ops). Steps: audit/onboarding/s5/LAUNCH_GIT_ADD.md (owner pulls data worktree first). CLAUDE.md + src/CLAUDE.md updated. UI shots audit/onboarding/s5/final_shots/.
- 02:10Z 12-20: owner: big whole-catalog undecided review NEXT WEEK after reset (docs/deferred-link-review.md "Planned"). Pre-launch fixes done: canadianliquor.js drops "(Case of N)" titles (+3 hides for existing rows), BCL logo now local viz/img/stores/bcl.svg (old guidedby.ca URL dead), Willow Park logo local. Gin liqueurs stay VISIBLE (owner), hides 1,501. Pending owner: #/stats nav decision; then data pull + apply (LAUNCH_GIT_ADD.md).
- 02:40Z 12-20 RESUME (pre-compact): ALL pre-launch fixes done incl. #/stats greyed (bottom_nav.js disabled tab + search_page.js button, style.css .isDisabled, tooltip only). NEXT: owner runs `cd .worktrees/data && git pull --ff-only`; then I run the 3 data steps in audit/onboarding/s5/LAUNCH_GIT_ADD.md §A (links proposal --apply ~8 min, copy stage sku_collisions.json + validate, copy hide/sku_hidden.proposed.json [1,501]); owner commits data then main (§B). Nothing running.
- 03:00Z 12-20 RESUME: owner PULLED data worktree (now 84a5c7ff63). Backups of live links/collisions/hidden in audit/onboarding/s5/launch/live_before/. Link apply RUNNING in bg (task bamthzvv1, log audit/onboarding/s5/launch/apply.log; expect links 6,619->8,691 approx, ignores ->93,021). WHEN DONE: check log (no WARN), then cp audit/onboarding/s5/stage/data/sku_collisions.json .worktrees/data/data/ + node tools/validate_sku_collisions.js --root .worktrees/data (0 ERROR), cp audit/onboarding/hide/sku_hidden.proposed.json .worktrees/data/data/sku_hidden.json (1,501), then hand owner LAUNCH_GIT_ADD.md §A step 3 + §B.
- 16:20 12-19 local: DATA APPLIED to .worktrees/data (links 6,622->8,693, ignores 93,021, collisions 113, hides 1,501). Validator: 2 expected stale-matcher errors (liquormart, wowliquor not in live db until first scrape; build tools only WARN; CI does not run the validator). NEXT: owner commits+pushes data, then main §B groups, then plan §6 checks after first big run.
- 16:50 PT 12-19: LAUNCHED. data 837c951c7b (links 8,693 / ignores 93,034 incl. 13 CI pre-check ignores), main 6bc876276b, worker 4b6005a (MAX_STORE_IDS 256) deployed by owner. First big run dispatched: 50561445994 (bg watch buk6mgo8q). NEXT: plan §6 checks (FAILED line, per-store counts vs stage, auto_link output vs 145 expected, email GLOBAL_NEW ~1,257 marketNew, Release uploads, validate_sku_collisions 0 error), re-check the 5 vague CI pairs in docs/deferred-link-review.md.
- 17:00 PT 12-19 RESUME (pre-compact): first big run 50561445994 RUNNING (bg watch task buk6mgo8q; dispatched 00:49Z). Direct-IP 403s seen so far: Gull (known), Kensington (intermittent), The Crown Cellars (NEW: Cloudflare challenge on Azure IP; staged scrapes were residential). Auto-retry with vpn=true will follow for failed stores. WHEN DONE: FAILED line + retry run result per store (any store failing both egresses -> discuss with owner), per-store counts vs stage, auto_link output (~145 expected, none of the 13 ci_precheck ignores), email pack GLOBAL_NEW (~1,257 marketNew) + dropped-store OOS, Release uploads OK, validate_sku_collisions 0 error on .worktrees/data after pull, measure scrape vs build minutes (estimate 60-75 total first run), re-check 5 vague pairs in docs/deferred-link-review.md. Small list is 8 stores (whiskydrop, maltsandgrains added at launch).
- 01:15Z 12-20 RESUME: big run 50561445994 still running (watch buk6mgo8q). Uncommitted in .worktrees/data: 16 split removals (Appleton + 15 name-only splits), CLS 134232 raw hide removed, 3 links (Diplomatico Legacy typo, Old Monk 750 LEO, Romero Amber LightHouse). Judging 1,129 deferred pairs touching unique new-store listings: audit/onboarding/s5/waves/uq (s1-3 Sonnet, h1-6 Haiku; h1-3 + s1-3 launched, h4-6 next) -> collect decisions into a proposal, apply with greedy/applier. Owner commits AFTER the run lands + pull. Preview tool: audit/onboarding/s5/unique_new.js.
- 01:40Z 12-20 RESUME: uq judging DONE + applied to .worktrees/data (uncommitted): links 8,713, ignores 93,629, splits 97, hides 1,541. Rejected: 10 weak links, 9 links contradicting older ignores (Glenlivet 12 Double Oak x3, Glenfiddich 14/23, Botanist Islay, Rebel Yell, Mount Gay Amber Sleeve, Hibiki Harmonay; in uq/collect.py + proposal history), 183 ignores touching generic-title skus, 36 non-high Haiku ignores. Pre-existing live conflict: u:806cd9be vs 847238 ignored but joined via auto-links (143551). Big run 50561445994 still running; owner commits after it lands + pull.
- 02:00Z 12-20 RESUME (pre-compact): big run 50561445994 OK (42 min, 99 stores, FAILED 13 stores = bot walls: Gull, Elbow, KWM, Crown Cellars, Highlander, Color de Vino, Every Wine (CF); Silver Springs, Wow (Imunify360); Crestwood, Hinton (SiteGround captcha); Always (no product cards); Sierra ETIMEDOUT). VPN retry 50565305938 RUNNING (bg bkqni0li1). RUN AUTO-LINKER ADDED 752 links; 185 merged 25 ignore-separated groups via size-less Co-op hubs (coop chain-*/other-whisky never staged). FIX on main: tools/auto_link_classify.mjs live-DSU guard (refuses links joining ignored groups or different sizes); owner staged main (+plan/deferred doc). DATA TODO after retry: owner `git restore`/pull .worktrees/data (my uncommitted sku_links edits conflict) -> node scratchpad/repair.js --write (drops the run auto-links, ts>=2026-12-20T00:49) -> re-apply scratchpad/spot.json, waves/uq/proposal.json, scratchpad/owner2.json (EH Taylor bundle, EC12, Gibsons Bold 750 split) -> collisions (97) + hidden (1,541) edits must survive (backup first: scratchpad/sku_*.mine.json) -> DSU check ignores vs links -> owner add/commit data. Then: per-store counts, Always Liquor adapter check, CLAUDE.md update. Scratchpad=/tmp/claude-1001/s/262165716755/scratchpad. Meters 5h=78 wk=70.
- 10:40Z 12-20: owner spot-checks 3. Hides +14 (Crown Cellars baijiu x12 + Lairds Applejack, Evolution Wisers OF), un-hid 2 wrong tequila hides of OK Spirits Laird Tequila FINISH (arcguisachan/urbanliquor 433439); hidden now 1,553 (backup scratchpad sku_hidden.mine.json). Links queued in scratchpad owner3.json (Argyll JD 1.14 117739->746258; Evolution JW Discover u:e20131b7->808057), apply after the data pull with spot/uq/owner2. POST-RESET TODO: brand sweep of the 726 in-stock unique new listings (pair generators miss cross-code size/brand matches, e.g. Argyll JD 1.14 never generated); judge brand-by-brand with every listing of the brand (Macaloney is the worst: codes disagree with names at Public 067325, TBC 417504, Mid Island 417499; Twa Cask Speyside 186472 vs 186481). Also: JohnB JW Song of Ice/Fire carry each other's BC codes (148534/148525); Nesters Kaiyo Mizunara 157113 ambiguous; Evolution JW Collection 4x200 vs 809107; Mr Kylin (Crown Cellars) maybe baijiu. Short-scrape choice: measure per-store <12h sell-outs after ~1 week of history (watch KWM, Strath, Liquor Bank, CLB, 5 Vines).
- 11:00Z 12-20 RESUME: repair kit copied to audit/onboarding/s5/launch/repair-2026-12-20 (spot.json, owner2.json, owner3.json = 5 queued links, repair.js, *.mine.json backups; hidden 1,553 is the live uncommitted file). Steps after VPN retry 50565305938 finishes: owner `cd .worktrees/data && git checkout -- data/sku_links.json && git pull --ff-only`; then node audit/onboarding/s5/launch/repair-2026-12-20/repair.js (dry) -> --write; apply spot.json, waves/uq/proposal.json, owner2.json, owner3.json via tools/apply_audit_proposal.js --proposal X --apply; verify collisions 97 / hidden 1,553 vs backups; DSU ignored-joined <=1; validate_sku_collisions; hand owner data git add. Main: owner re-add STORE_ONBOARDING_PLAN.md, commit+push before next run.
