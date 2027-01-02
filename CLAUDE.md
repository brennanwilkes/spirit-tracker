# Spirit Tracker

Automated price tracker for Canadian spirits (whisky, rum, gin) across ~110 BC and AB liquor retailers (113 adapters; 36 until the 2026-12 onboarding launch). Scrapes stores on a schedule, stores price history as JSON, and serves a browser-based visualization dashboard.

Long-form history, measurements and incident write-ups live in `docs/`; each section below points to its doc. Read the pointed doc before working in that area.

## Git Workflow (Critical)

Two-branch model:
- `main` — all source code lives here. Make code changes here.
- `data` — all scraped JSON databases, reports, and viz artifacts live here. Never commit code changes to this branch.

`.worktrees/data/` is a git worktree pointing at the `data` branch. It is managed entirely by `scripts/run_daily.sh`. Do not manually commit into it.

Remote branches `stviz/issue-*` are leftovers of the retired GitHub-issue link-edit flow (workflow and tool removed 2026-10-12); safe to delete (0.3 MiB unique, cosmetic).

## Data branch, Release assets, repo size

Full history (LFS removal, growth measurements, forecasts, limits, rollout check-lists): `docs/data-branch-growth-mitigation.md` (archive section at the end).

- **No Git LFS** (removed 2026-06-11: LFS *bandwidth* blew the free budget). All workflow checkouts are `lfs: false`; `run_daily.sh` exports `GIT_LFS_SKIP_SMUDGE=1`. Locally `.git/lfs` holds ~2.5 GB orphaned objects (`git lfs prune` reclaims).
- **The `data` branch is NOT squashable.** `data/db/*.json` holds only CURRENT state (`name`, `price`, `sku`, `url`, `img`, `removed`); the price history IS the git commit history of `data/db/**` (what `build_viz_sku_cache.js --full-reindex` walks). `reports/common_listings_*` (retired 2026-12-23) survives only as history nothing reads.
- **HEAD-only derived artifacts ship as GitHub Release assets on fixed tags, overwritten each scrape (`scripts/upload_release.sh`), NOT committed:** `sku_embeddings.json` (`embeddings-latest`), `index.json` (`index-latest`), `recent.json` (`recent-latest`), `viz/data/skus/**` as `skus.tar.gz` (`skus-latest`), `rarity.json` (`rarity-latest`), `#/stats` data (`stats-latest`). `db_commits.json` is neither: `run_daily.sh` rebuilds it from git history each run, BEFORE `build_viz_index.js`, which needs it for first-seen dates. `run_daily.sh` keeps worktree copies but excludes them from the commit (`git rm --cached` + `:(exclude)` pathspecs, which are load-bearing because the data branch's own `.gitignore` does not ignore `viz/data/`). `pages.yaml` stages them into the Pages artifact at deploy. skus tarball is restored before every build (and by the email pack).
- **Replace a Release file only with `bash scripts/upload_release.sh <tag> <file>`, never `gh release upload --clobber`**: that deletes the old file first (cli/cli#8822), and one failed upload stopped every site deploy on 2027-01-02.
  Workflows download with `bash "$FETCH_RELEASE"` (`.github/actions/fetch-release`), which waits out the second a file is being swapped.
- **Uploads MUST happen before the push in the same run**, or the deploy and email pack use stale assets. A `WARN: … Release upload failed` in run output means the next deploy is broken/stale.
- Size (2026-10-10): 682 MiB GitHub-reported, growing ~37 MiB/mo (≈ July 2027 to the 1 GB *recommendation*; ~Feb–Apr 2027 if the store count doubles). There is NO automated email at 1 GB and NO push block at 5 GB; hard limits are 100 MiB/file and 2 GB/push. Real cost of size is CI clone time (`fetch-depth: 0`). Reserve lever: one-time `git filter-repo` dropping derived-artifact history (~500 MiB back; must preserve `data/db/**`). Re-measure with `gh api repos/brennanwilkes/spirit-tracker --jq '.size/1024'`.
- **A `data/db` file is written only when a listing (or guard field) changed** (`db.js::writeDbIfChanged`, 2026-12-23). So `updatedAt` = last change; the last clean scan of each file is in `data/db_last_scraped.json` (`src/tracker/last_scraped.js`; failed and guarded categories keep their old time), which feeds the API's `lastScrapedAt`. Reason: the push uses `--no-thin`, so every push uploads a full compressed copy of each touched file, even for a one-line change. Before adding a committed file that is rewritten every run, count its full size per run, not its diff.
- Free-tier limits depend on the repo staying **public** (Actions minutes would exhaust a private bucket in ~10 days).

## SKU Identity & Canonical Mapping

Two link sources feed one canonical map (union-find):

- `data/sku_links.json` — written by the CI auto-linker and hand-run agent audits (the human `#/link*` pages were removed 2026-10-12); cross-store equivalences + `ignores[]` (hard negatives)
- `data/sku_links_auto.json` — **auto-generated** by `src/tracker/merge.js` when `pickBetterSku()` upgrades a record's SKU in place (e.g., `u:URL-hash` → real numeric SKU after a hydration pass). Backfilled once from git history via `tools/backfill_sku_transitions.js`.

Consumers union both files via:
- Node: `src/utils/sku_map.js::loadSkuMap()`
- Viz: `viz/app/api.js::loadSkuMetaBestEffort()` → `viz/app/mapping.js::loadSkuRules()`

**Per-user cloud keys (favourites, scores, sampled) must fold to the canonical sku**: a link can change a group's canonical, which once made shortlist scores "vanish" (2026-12-20; data was intact). `viz/app/canon_keys.js` folds stored keys on read and clears alias keys on write; use it for any new per-sku user data.

Tools that build local DSUs (`tools/build_email_event_pack.js`) go through `src/utils/sku_canonical.js` (CJS) / `viz/app/sku_canonical.js` (ESM) — parallel files that must stay in sync. Every canonical loader folds `id:N` ≡ `N`.

The email pack has its own git-based map and must union both files too: until 2027-01-01 it read only `sku_links.json`, so a listing whose code changed in place was emailed as sold out plus just landed.

The orphan-DB-file auto-flip in `src/tracker/orphan_dbs.js` handles the case where a store's category URL changes and the old DB file becomes stranded — runs at the end of every `node bin/tracker.js` invocation. It also retires a DROPPED store: any DB file whose store key has no adapter in the full registry gets every listing flipped to removed (how a live store is dropped: delete the adapter + its `index.js` line, KEEP its `viz/app/stores.js` entry and logo so its history still renders; High Point, 2026-12-12). It and `category_scan.js` must both derive filenames via `db.js::dbFileForCategory()` (drift once flipped whole categories to removed; see `docs/history-flip-flop-root-causes.md`).

**Readers of `sku_links.json` must not swallow errors.** `build_email_event_pack.js` once read it via `git show` with the default 1 MiB `maxBuffer`, swallowed ENOBUFS, and lost every link for 5 days (2026-10-04→09). Now 512 MiB buffer; only "path absent at that commit" returns null; a missing links file throws (`diff_report.js` too).

**Alert email subject and summary** (`spirit-tracker-api/src/email_summary.ts`, 2027-01-01): rare arrivals first, then a store with 10+ listings cut 5-60% as ONE line with its best deal, then the rest by star, score,
rarity and discount. Counted over the whole pack, not one user's rows. A cut over 60% is taken for a price correction. A bottle new to the whole market is never called rare (no history to score). Stars and scores only rank.

### SKU collision splits (`data/sku_collisions.json`)

Two different products can share one SKU when store numbering overlaps (BC vs AB, Sierra Springs / Wine and Beyond `id:104xxxx`, or a store re-using a sku). Listings aggregate by sku, so they merge with no link to remove; the fix re-keys one side to a synthetic `c:<normSku>:<tag>` key. Detail: `docs/linker-audit-findings.md` §"SKU collision splits" (the referenced `docs/sku-collision-split-plan.md` does not exist in the repo).

- Entry: `sku`, `products`, `keep`, `split[]` = `{key, listings: [{storeId[, url]}]}`; `storeId` is the db-file prefix; `url` only when one store carries both products. List only collisions whose products belong in DIFFERENT groups (`876891` Springbank bundle vs Springbank 10 is benign: do not list).
- **Resolved where a `data/db` row is read, never written into `data/db`**: `src/utils/sku_collisions.js` `loadCollisionSplits().resolve(storeId, sku, url)`, called by every build tool, the tracker's auto-link writer and cheapest index, and the audit tools. The SPA never loads the file; only `displaySku` strips `c:…`.
- **A missing or malformed file throws**, including at tracker startup (`src/main.js`), so run `bin/tracker.js` from `.worktrees/data` (or with a `DATA_DIR` that has it).
- Hidden entries match the RESOLVED key (hide a split listing as `c:…`).
- A split names STORES, so a store that later stocks the split-off bottle under the same code lands on the `keep` side and joins the wrong group (KWM's Tartan Army Ben Nevis on Alberta code `837187`, 2026-10-23). It looks like a bad link but no link exists: extend the split's `listings`. Shared Alberta codes (Signatory, OMC, Penderyn single casks) are the usual cause.
- Edit = JSON edit + `node tools/validate_sku_collisions.js` in the data worktree (0 ERROR). The SKU cache self-rebuilds affected history via `viz/data/skus/_collisions.stamp`. The scraper re-points `sku_links_auto.json` onto new splits but never back: removing a split or renaming a tag needs a hand edit of the auto links.
- `c:` keys are ordinary skus (linkable, trainable, embeddable). Ignores aimed at a split-off product no longer apply; re-add them on the `c:` key.
- `tools/detect_sku_collisions.mjs` regenerates the candidate census from `index.json` (candidates, not verdicts; ~10% real).
- Distinct from the same-STORE collision class in `merge.js` (fixed: a skuKey rematch is a url migration only when the old url is NOT also in `discovered` this run).

## Auto-Link Classification (CI)

`tools/auto_link_classify.mjs` (Node ESM) runs every scrape in `run_daily.sh` — AFTER the per-build embeddings are written, BEFORE rarity and the email pack. It reuses the LIVE ranker end-to-end (`tools/linker_ml/featurize.mjs::buildEnv` + `recommendSimilar` + the GBT blend — never forks scoring) and appends pairs ≥ `autoLinkConfidenceBar` (0.95, the 99%-precision bar) to `data/sku_links.json` as `{ fromSku, toSku, confidence, source: "auto-classify", ts }`. Full detail + measurements: `docs/linker-audit-findings.md`.

- **An auto-link is a REAL link everywhere, immediately** (all consumers read only `fromSku`/`toSku`; it groups in the catalog and fires email alerts at once). Old entries may carry `status:"pending"`; nothing reads it.
- **CI is NOT a complete linker.** Recall at the bar is ~45% for a new listing joining a group, and it anchors only SKUs first-seen in the last 25 days (`--since 25`). Older and below-bar pairs are left to the **whole-catalog undecided-pair pass**, whose candidates are the UNION of every generator at its own bar: the retired page replayed by `tools/audit_page_oracle.mjs` (modes classical / prod / linear / ai, plus `--all-anchors`; owner bar 0.2 for classical and prod), classical over store-name variants (`audit_classical_pairs.mjs`), GBT top-20 (the `audit_new_listings.js` rich file) and embedding neighbours (`--emb-neighbours`). Every scoring model is its own generator: models that disagree surface pairs the others bury. Done = `tools/audit_coverage_check.js` MISSING 0 per generator; its `--union-out` feeds `audit_undecided_pairs.js --union --compact`. Runbook: `docs/audit-runbook.md` first section. Running handoff: `audit/oracle-2026-10-14/HANDOFF.md` (local; 2026-10-24: every 0.2-bar band, the close-out regen `r7` and its residue `r8` judged and applied; generators via `scripts/run_gens.sh`, waves via `scripts/wave_collect.sh` / `wave_apply.sh` / `batch_status.js`). Name-conflict pre-label + confirm-mode prompt (`audit/oracle-2026-10-14/scripts/prelabel.js`, `prompt_conf.md`; ~0.8K Haiku tokens/pair vs ~1.1K) is the band recipe in its §5. Below 0.3 the bands are ~99% hard negatives (1 link in ~9,700 pairs).
- Candidate blocking: only candidates sharing a distinctive token / SMWS cask code are scored (precision-preserving; `vocab`/`groupIndex`/`sameGroup` stay full-catalog so scores equal the live ranker). Only the ANCHOR set is recency-bound; the full catalog is the candidate pool. Dedup against links/ignores makes re-runs a no-op; flushes every 400 anchors. `--max-anchors N`, `--dry-run`, `--top K`. Backlog sweep over all SKUs: by hand with no `--since`.
- **A backlog sweep is not a cron run and must not be applied blind** — triage it as an `agent-audit` proposal (the 2026-09-20 40-day sweep had 16 of 66 false positives).
- **`recommendSimilar` can return popularity filler** (≈4.2, clears any bar) when nothing survives its fine stage; those rows carry `fallback: true` and every caller that thresholds `score` must skip them.
- `run_daily.sh` stages `data/sku_links.json` so appends commit.
- Precision first: improve features/labels before ever lowering the bar.
- **Live-group guard (2026-12-20):** before appending, the classifier keeps its own union-find of the live groups and refuses a link that would join two groups containing an ignored pair, or whose sides have explicitly different sizes (`size.js::sizePenalty < 1`); refusals are counted in the summary. Added after the launch's first big run: all ~21K new listings were "first seen in 25 days", so every one was an anchor, and size-less Co-op names acted as hubs; 752 auto-links joined 259 ignored pairs across 25 groups (750 mL with 1.75 L, Silkie with Dark Silkie). Repair = drop the run's auto-links (`audit/onboarding/s5/launch/repair-2026-12-20/repair.js`) and re-apply curated proposals. Expect a burst of anchors after any future store onboarding.

## Hidden Listings

`data/sku_hidden.json` curates per-`(storeId, rawSku)` listings that should never appear in the UI or fire email events. Hides apply to that store's record only. Details and sweep history: `docs/hidden-listings.md`.

- **Two lists in the file:** `hidden` = one store's listing; `products` (2027-01-01) = a whole product for everyone, one `{sku, name, reason}` each. `buildHiddenSet` expands a product at load time to every sku linked to it at
  every store, so a wrong link hides a good bottle and fixing the link brings it back. Delete an entry to show a product again. The linker and audits still see these products on purpose: a new spelling must link to its group to be hidden.
- Parallel loaders `src/utils/sku_hidden.js` (CJS) / `viz/app/hidden.js` (ESM) — keep in sync (`loadHiddenSet()`, `isHiddenListing(set, storeId, sku)`).
- Edits via local dev only: `POST /__stviz/sku-hidden` `{ storeId, sku, reason? }` in `viz/serve.js`; ✕ button on item-page store rows, gated by `isLocalWriteMode()`.
- Enforced in `viz/app/catalog.js` + each index-loading page (`search_page.js`, `store_page.js`, `shortlist_page.js`, `item_page.js`), `tools/build_viz_recent.js`, `tools/build_common_listings.js`, and `build_email_event_pack.js::ingestDbObject`.
- `tools/build_viz_sku_cache.js` and the scraper are intentionally NOT filtered (data preservation). Hidden SKUs are excluded from linker ML training/eval.
- `pages.yaml` stages `data/sku_hidden.json → viz/data/`.
- Policy: off-category listings (tequila, mezcal, wine, cognac / brandy, liqueur incl. cream and rum liqueurs (but flavoured gins and gin liqueurs stay visible: "flavoured gin is still gin", owner 2026-12-20), RTDs and cocktail kits, soju, shochu, makgeolli, sake, baijiu (owner 2026-12-19), non-alcoholic, non-products) and Sortilège, akvavit, Cloud House (owner 2027-01-01) and **multi-dram sets** (advent calendars, tasting/sampler sets, Drinks by the Dram, SMWS outturn kits; exception: the Shelter Point Flight Pack `429855` stays visible, owner 2027-01-01) are hidden at EVERY store carrying the sku — but check each store's row by name, the same sku can be a different product elsewhere. Brand gift packs of minis and packs of real bottles (incl. mixed-expression packs: Appleton 3×200, JW Family Collection 4×200) stay tracked. Spiced / flavoured rums, flavoured whiskies, Bumbu, Don Papa and every Captain Morgan are hidden through `products` (419, hand-picked, owner 2027-01-01). Not by sugar: El Dorado, Diplomatico, Zacapa, Zaya, Planteray XO and cask finishes stay, and so do a few well regarded flavoured ones (Stiggins', Cut & Dry, Canerock, Chairman's Spiced). New flavoured products (about 7 a month) are added by hand: `docs/handoffs/flavoured-spirits-filter.md`. Moonshine (flavoured or not) and vodka are off-category: hidden (owner 2026-10-30). Manual; no name-pattern rule. KWM `PE …` listings are paid tasting events (non-products, hidden); nameless placeholder titles that only produce undecidable pairs are hidden on owner say-so (2026-10-23). Store price typos (Liquor Ex Outlet $0.45 Suntory AO, Horseman $8,100 Jameson) and case-of-N rows filed under the single bottle's code are hidden too; un-hide when the store fixes them. Count 1,770 on 2026-12-24 (949 before the 2026-12 launch). A numeric sku may be written `id:N` or `N`: `listingKey` folds both (until 2026-12-24 the `id:` form never matched on the site or API).

## Public API

`docs/public-api.md` = the contract for outside callers (Bar 532 is one), published as `data/api/v1/README.md` on the site: keep it caller-facing. `tools/build_public_api.mjs` runs in `pages.yaml` and writes `viz/data/api/v1/`; `spirit-tracker-api/src/public_api.ts` serves `/v1/` by filtering the `lookup/` files and byte-range reading the product files. Reasons and measurements: `docs/public-api-plan.md`.

- Bottler spellings (`g&m`, `smos`) reach the API and MCP workers as `queryRules` inside the `lookup/` files and `market.bin`; edit only `viz/app/search_aliases.js`.
- v1 fields are add-only. After any change run `scripts/check_public_api.mjs` in the API repo.
- Free plan: 10 ms CPU and 50 subrequests per request, and one daily request cap shared with logins, email and the scrape clock.
- Range reads must send `Accept-Encoding: identity`: GitHub Pages otherwise answers with ranges of the gzip stream.
- Every deploy replaces the whole site, so "write nothing and the old file stays" does not work; failing the deploy does.
- No short address (owner, 2026-12-22): GitHub Pages cannot redirect or rewrite, and a Worker custom domain needs the DNS moved from Namecheap to Cloudflare, which the owner ruled out. A JS redirect page was rejected too (it fails for code). Callers use the `workers.dev` URL.
- Live check 2026-12-22: 330 whisky searches, up to 25 at once, all 200, mostly 0.1-0.8 s. The real CPU figure is only on the Cloudflare dashboard; if error 1102 appears, store the lookup columns as binary.
- **MCP server + D1 (D1 and the reading tools live since 2026-12-24; state and next steps in `docs/mcp-plan.md` §0):** lets Claude search, plan orders and edit a
  person's shortlist. Its own worker (`spirit-tracker-api/src/mcp/`, `wrangler.mcp.jsonc`), so a fault there cannot stop logins, emails or the scrape clock.
  - It reads `data/api/v1/market.bin`, written and self-checked by `tools/lib/market_bin.mjs`. After changing either, run `scripts/check_mcp.mjs <site-dir>` in the API repo.
  - Favourites, scores and tasted marks move from KV to D1, one row per change, because KV rewrites whole lists from a copy up to a minute old. The old KV
    lists are not kept up to date: a rollback needs `scripts/bottles_to_kv.mjs`, and coming forward again `scripts/bottles_from_kv.mjs`.
  - Sign-in goes through the site (`#/connect`), which proves the account with a one-minute ticket signed with `CONNECT_SECRET`.
- A new store category key must be added to `CATEGORY_TO_TYPES` in `viz/app/spirit_types.js` (single source for the site, email pack, stats and API); an unknown shelf is typed from the name only, and an untyped product shows under EVERY type filter. A shelf key is shared by all stores: `other` is whisky at Sierra Springs but mixed at John B and Crown Cellars. After a rule change, diff the types of every `index.json` row before and after.
- Bar 532's `wrong-products.json` is an input to hand-run data reviews, never to the pipeline (owner 2026-12-24): steps in `docs/audit-runbook.md` §"Wrong-category check".

## Rarity Scoring

`tools/build_viz_rarity.mjs` (after `auto_link_classify.mjs`) writes `viz/data/rarity.json`: `r` = how few shops have a bottle on an average day x how fast it sells, less up to 25% for standing on a shelf at its usual price, rebuilt 2027-01-01 on the `#/stats` history.
Formula, owner rulings and measurements: `docs/rarity-scoring.md`. Why a bottle scores what it does: `--explain "<words>"`.

- One score for the site, emails, API, MCP and the drop watcher; `q` (repeated fast sell-outs) ranks the quiet-drop pages. Do not add a second formula or a confidence number.
- Repeated fast sell-outs weigh most; price counts a little, only against the bottle's own usual price; no "gone too long" decay (owner).
- Tiers: `rare` = the rarest 7.5%, `staple` = the most common 10%, the rest `common`.
- **Check ~2027-01-15:** the 79 launch shops give no sell-out evidence in their first 15 days; look at both ends of the list again.
- Colors: `viz/style.css` custom properties (`--rarity-staple-*`, `--rarity-rare-*`); mirrored as parallel CSS in the email repo `~/spirit-tracker-api`. Packs carry only the raw `rarity` number; the renderer thresholds and styles. **Email gotcha:** Gmail dark mode inverts solid colours but not gradients, so no opaque colour may sit in a card gradient; the rare star fade is baked into `viz/email-assets/rare-stars-fade.svg`, so the Pages deploy must ship it before the email worker.

## Flip-Flop (Transient Change) Handling

**Canonical definition: a self-reverting change within a 48h window is a flip-flop.** Keep the window in sync across: `tools/build_viz_recent.js` (feed coalescing; a deeper drop still fires), `tools/build_email_event_pack.js::isFlipFlop`, and `healBlips` in `tools/lib/stats_history.mjs` (`#/stats` and rarity). `viz/app/flip_flop.js` (item chart) is a different, stricter rule: it flags only a *repeating* two-state oscillation (≥4 spells, interior legs ≤ `FLAP_WINDOW_MS` = 3 days) and renders it dashed, never suppresses; its window need not match. Full spec: `docs/history-flip-flop-root-causes.md`.

Before "fixing" apparent flip-flops, read that doc: three scraper root causes were fixed 2026-09-04 (orphan-DB filename drift, same-store SKU-collision annihilation in `merge.js`, ARC/Barnet page-boundary skip), with a reusable diagnostic method. Live gotchas from it:
- ARC uses `sortBy: "name_asc"` plus a re-sweep with a DIFFERENT sort when `rawIds.size < items_count`. **Deliberately no "preserve unseen listings" fallback** (would pin real sellouts live). Other Barnet stores (`highpointbws`, `newdistrict`, `vintage`) still default to `price_desc` and likely carry the same latent straddle.
- Tudor's `?variant=` flow mutates `it.url` in place; the `merge.js` `!discovered.has(hit.url)` guard relies on that.
- NOT bugs: Liberty's mass drops (hides OOS products), Liquorama's toggles, Malts & Grains onboarding.

## `#/stats`

Seven tabs, one chart each, from one file: `viz/data/stats.json` (Release `stats-latest`), rebuilt from scratch on every run by `tools/build_viz_stats.mjs` from the per-SKU history. Design, rules and measurements: `docs/stats-rework-plan.md`; look: `docs/stats-rework-mockup-11.html`. Built 2026-12-22.

- **When an adapter's price basis changes (tax, member price, another price field), add a row to `RESTATE` or `STEP` in `tools/lib/stats_history.mjs`.** Older prices are restated onto today's basis; without it the change reads as a market move or a storewide sale. A safety net catches big ones with a WARN. The recent feed and alert emails have no such protection: the 2026-12-22 GST switch showed there as ~1,060 price drops.
- **Sell-outs are picked by rule, never by hand (owner 2027-01-01): `sellOut` in `tools/build_viz_stats.mjs`.** Needs 3+ arrivals gone within 90 days, at 2+ stores, from 2+ deliveries, $75+; ranked by
  sell-out rate x log of how often. Scotch and World take only series of 3+ editions; elsewhere a single bottle counts when 40% of its arrivals sell out. Lines may come and go with the market, bottles the
  owner once turned down included: do not pin, ban or merge one by hand. A wrong line is a grouping or classifying bug.
  A line is one product or one collection of editions, never two bottles under one label: `tools/lib/product_series.mjs` works that out from store names alone. Tabs go by maker (`CAMPBELTOWN`,
  `ALLOCATED_HOUSES`, `CLASSIC_HOUSES` in `stats_index.js`, kept broad); a bourbon in neither list is not drawn (the Craft tab was dropped). Lines per tab: `SELL_LINES`. Campbeltown runs over 30 days
  (`SELL_SPAN`, and `LAST_DAY` in `stats_page.js`), the rest over 90. The build log prints each tab's picks and the next eight.
- Sell-outs show only bottles expected to come back (restock, new edition, any store). Flavoured whiskies (named so, or under 40% ABV: Motorhead Inferno) are left out, of the average too. Stock already on a shelf when the watch starts is followed from that day (`arrivals`, 2026-12-29): counting new arrivals only made bottles that never run out look rare (Canadian Club 40s 11% left, really ~47%). "Gone in Nd" = every one followed sold. A bottle back at a store within 7 days never left (`arrivals`); shops relist after 4-7 days all the time. A store that blocks the scraper stands still in our data and once read as stock that never sold (Color de Vino, 54 days; Gull, Elbow, Highlander, RMWSB too): `data/db_scrape_gaps.json` records each gap of 2+ days (`last_scraped.js`; older ones in `OLD_GAPS`), and those days count for nothing: gone when the store came back = sold on the last day seen, still there = never left. Bottles gone the same day they came are in `item.brief` (the daily arrays are midnight snapshots and miss them).
- Age indexes are by rule too (official single malt Scotch at 3+ stores). Hand-picked: gin, rum, NAS and cask strength bottles, price brands, `src/utils/brands.js`, indie bottlers; about one edit a year. `tools/check_stats_lists.mjs` lists what is missing (`--since` = also new one-offs, indies and blends the name rules may have misread); reviewing all of it is a step of every SKU audit (`docs/audit-runbook.md` §"Hand-kept `#/stats` lists"); after a rule change run `tools/check_stats.mjs`.
- **Cask strength is one hand-picked list for every tab** (`BOTTLES.cs`, 50 bottles, owner 2027-01-01): the same product every batch or year, at about the same price, sold mainly on its strength; nothing over 18 years, no Diageo Special Releases but Lagavulin 12. A new batch's sku goes in its bottle's row. Listed bottles are kept out of the NAS and age groups even when their names never say cask strength (Uigeadail, Cairdeas, Victoriana). Macallan 12 110 Proof and Ardbeg 10 CS have one release so far: drop them if no second comes.
- Every age group (Prices, Cost, Brands) is official single malt Scotch only: no blends, Irish, Canadian or bourbon (owner 2026-12-29, after comparing scenarios: mixing them shrinks the BC / Alberta gap by mix alone).
- Prices, Cost and Brands use official 700/750 mL bottles only (owner 2026-12-29; the Indie and SMWS maps are the exception). A bottle is an odd size when most of the names that state a size say so (`odd`). Age groups, brand lines and brand tiles hold a brand's regular range only (`coreRange`: no `special` editions or single casks, nothing at under 15% of the shops its widest bottle reaches): one $470 release once turned the $81 Highland Park 12 red. A new one-off that slips in goes in `SPECIAL` (`stats_classify.js`); the word "edition" alone is no sign (Distillers Edition). Stores counts and compares official full-size bottles; Sales looks at the whole shelf on purpose.
- Stores circle size = true exclusives (no other store has EVER had it, not "last in stock") of the tab's whole category: price groups hold only widely carried bottles, so counting inside them gives zero (owner 2027-01-01). All circles match when no store has more than 2.
- A brand tile searches for the brand plus the words all its bottles on that map share (`brandSearch`). In search a two-digit token is a whole number: "12" no longer matches a sku containing 12.
- Indie bottlers: one table, `BOTTLERS` in `stats_classify.js`; "is it indie" is derived from it. A bottler's ranges, house brands and abbreviations count as the bottler (owner,
  2026-12-23), so add them to its row. Black Tot is left out on purpose: it has its own price line, and price lines skip indie bottles.
- `data/stats_history/YYYY-MM.json` on the data branch is the first big run's copy each month: never overwritten.
- The old pipeline (`common_listings` reports, series bundles, Release `stats-series-latest`) was removed 2026-12-23; `docs/stats-series-bundles.md` is history.

## Datacenter-IP Blocking / VPN egress

Cloudflare challenges the runner's Azure IP at several stores (elbowliquor, colordevino, gull, highlander, thecrowncellars, everywinespirits; KWM plain 403; Imunify360 at silversprings and wowliquor; a bot page instead of Woo JSON at crestwood and hintonliquor; alwaysliquor shows "no product cards"; sierrasprings times out. All 13 failed direct on the 2026-12-20 first big run and all passed on the VPN retry, so since 2026-12-21 a scheduled direct big run skips them (`VPN_FIRST_STORES` in `cron_tracker.yaml` → `STORES_EXCLUDE`) and hands them to its retry run, which goes through the VPN; Sherbrooke and Everything Wine were dropped 2026-12-18 because they are challenged residentially too, see `docs/dropped-stores.md`). **Check this before "fixing" an adapter**: these scrape cleanly from a residential IP. A store whose categories ALL fail never enters `ranStoreKeys`, so its data goes stale, not corrupted. Everything Wine is challenged even residentially. Detail: `docs/vpn-setup.md` (archive section).

- Routing: smalls dispatched with `vpn=true`, bigs `vpn=false`; the retry uses the OPPOSITE egress, and after a direct big run it also carries the skipped VPN-first stores (so it fires every big run). A scheduled VPN small run does the reverse: it skips `DIRECT_FIRST_STORES` (zyn, whiskydrop, canadianliquor, lime, vinearts; Shopify answers 429 to the shared VPN address, seen from 2026-12-28) and its direct retry scrapes them, so a retry follows every small run too. A store that starts passing direct again can leave the list; one challenged on the VPN too belongs in `docs/dropped-stores.md`. Tunnel: `scripts/vpn_up.sh` (secret `PROTONVPN_WG_CONF`), best-effort, falls back to direct with a `::warning::` and a `vpn:` commit-body line. (The 2026-07 "Azure filters WireGuard" conclusion was wrong.)
- **One VPN job at a time per ProtonVPN key:** any workflow that calls `vpn_up.sh` with `PROTONVPN_WG_CONF` must join concurrency group `tracker-cron` with `queue: max` (`source_access.yaml` VPN half and `vpn_diag.yaml` do since 2026-12-24). An access test overlapping a retry is the likely cause of a run where every request failed (`docs/vpn-setup.md`).
- **Overnight empty catalogs (not an adapter bug):** Liquor On McLeod and Mid Island Co-op's Departure Bay shop (Barnet 402) return 0 or partial rows around local midnight, so they fail the 23:25 PT big run and its retry on both egresses (2026-12-20, -21) and pass at 11:25. The guards keep their data, small categories included since 2026-12-24 (`src/CLAUDE.md` §"Mass-Removal Protection"); nothing to fix unless it spreads to the day run.
- BCL bad responses (403 / HTTP 200 `Total=0`) are caught by the central zero-scan guard `merge.js::guardLargeCategoryOnly` → `FAILED` category → retry. A store renaming urls must be followed by sku in both `merge.js` and `build_viz_index.js` (first-seen keyed by sku). (`docs/incident-2026-10-06-bcl-wnb-wipe.md` is referenced historically but does not exist in the repo.)

## New-store discovery + onboarding

**Onboarding (launched 2026-12-20; post-launch checks in §6 of `STORE_ONBOARDING_PLAN.md`):** `STORE_ONBOARDING_PLAN.md` (repo root) was the staged todo list (~82 new store keys in platform waves, pre-onboarding link audit, small-scrape trials); resume from its "Current position" line. Owner rulings 2026-10-21: ONE launch for all waves (store code stays uncommitted until every wave is built, pre-linked once, and a UI pass is done); **prices are recorded PRE-TAX when the store's own data gives that accurately (Barnet `net_price`), or when the store is KNOWN to show tax-in prices (tax taken off at scrape time, owner 2026-12-22); otherwise the number the store shows; never divide on a guess**; merged multi-location chains show the LOWEST in-stock price. Later-wave agent brief: `audit/onboarding/BRIEF_waves.md`. Store verdicts: `audit/store_hunt/round5-candidate-eval.md` incl. its "Re-assessment v2" section (2026-10-16; supersedes round 4 for verdicts; rerunning v1 drops the v2 section, so rerun `r5/candidate_eval_v2.py` after it). Count = in-stock whisky+rum+gin DISTINCT products (sizes count once; minis/packs/liqueurs/RTDs/fees don't). Owner rulings: soft ~50 bar, interest over count (rare / indie / cask strength / Benromach-type staples, sold-out ones count too; admission deliberately wide, only near-100%-mainstream stores dropped); drop only truly stale catalogs: three quiet weeks is NOT death for a low-volume store; stale = no product added in about a year (platform creation dates: Woo `date_created`, iOrders `created_at`, gulp variant ObjectId) or a provably non-syncing feed (e.g. beer quantities frozen for weeks) (owner 2026-11-06); a chain = ONE store unless its locations price differently. **Every store NOT onboarded gets a row in `docs/dropped-stores.md`** (ids, evidence at verdict, re-check request, flip condition; re-audit due ~2027-05): add the row in the same session that drops it.

State 2026-12-20: LAUNCHED (one launch for all waves). 112 adapters (dropped: Greenrock, Berezan, Coal Harbour, High Point, Sherbrooke, Everything Wine). §5 link audit done on a staged copy (`audit/onboarding/s5/`, local): every generator over the new stores' listings, judged in waves (Haiku `wA`/`wB`, deferred split groups `wD`, Sonnet second pass over the review pile `rv`), applied to the stage with `waves/chain.sh` (loop → applier) and `waves/greedy.py` (exact union-find filter that moves links joining an ignored pair to review; the applier's own conflict loop can stall). Launch = the stage's delta vs its base data commit (`audit/onboarding/s5/launch/proposal.json`) applied to `.worktrees/data`, plus the stage's collisions file and `audit/onboarding/hide/sku_hidden.proposed.json`. Pairs left undecided: `docs/deferred-link-review.md`. Conventions from the build:
- **Off-category rows are filtered in code, not only hidden:** `src/utils/nonspirit_names.js::isNonSpiritName` (explicit non-spirit signals; cask / finish / whisky words override; Añejo / Blanco never matched because rums use them) goes in each adapter's own hook (`allowProduct` / `allowItem`). Catch-all categories classify by name with `utils/barnet_spirits.js::barnetSpiritKind` (`ajax_catalog.js` `keepName`, Wix). Leftovers go to the hide list.
- **Real codes before hashes:** short numeric codes are real CSPCs (Crown Royal 750 = `1487` → `001487` at ARC / BCL / BSW): zero-pad via `id:`, never treat as junk. Wow Liquor's hand-typed UPCs go through `woocommerce.js` `handTypedUpc` (check digit; 11 digits = lost leading 0). Stores with no code anywhere (Shop N Save, Evolution, Always, most of Legacy AB) stay `u:`.
- **Scanners throw on a failed page** (gulp used to warn + break, which wrote an empty store on a 503).
- Checkout-verified price bases (owner 2026-12-11): gulp pre-tax, Abasand (Ecwid) pre-tax, Mixtale (Wix) tax-in (GST $0 at checkout). **Stores that show GST-in prices are recorded without the 5% (owner 2026-12-22):** silversprings, maltsandgrains, whiskydrop, mixtale, devine, bin104, crestwood, via the adapter option `gstIncluded` / `utils/price.js::removeGst`. It runs only on a price just read from the store, never in `finalize.js`: `shopify_collection.js` reuses the previous DB price when a product has none, and that one is already pre-tax. All seven AB; a BC store would need 15%. Evidence and unverified stores: `audit/tax-recheck-2027-01-01/REPORT.md` (local). Barnet records `net_price`; shops with `SHOP_CONFIG.net_prices: false` (John B, Cheers, Hope, Select, Silver Springs) SHOW tax-in `sale_price` (×1.15 BC, ×1.05 AB), so our price is lower than their page (John B checkout-verified tax-in, 2026-12-19).
- **A store moving its product URLs re-keys every `u:` listing** (Co-op moved to onlineshopping.coopwinespiritsbeer.com at launch): the old linked listings go removed and the new ones arrive unlinked. Relink old↔new by same store + identical normalized name (`audit/onboarding/s5/launch/repair-2026-12-20/rekey.json`).
  Co-op no longer needs this: its `u:` keys hash one fixed url form. Its World of Whisky shop has been offline since 2026-12-31 (re-check ~2027-01-08): `docs/handoffs/coop-everywine-failures-2027-01-01.md`.

**Next stores to build (29, owner plans the week of 2026-12-28): `docs/handoffs/dusty-stores-build-list.md`** has feed, categories, codes, tax basis and quirks per store.
**Dusty / rare store hunt (2026-12-22 to 24, wrapped up; no golden store proven):** state, add list, every failed approach and what to do if it is reopened are in `docs/dusty-store-hunt.md`; working files in `audit/dusty-2026-12-22/r6/`. Run its `tracked.py <name or host>` before calling a store new. Lessons: a store that refused, was empty or was a brochure site once deserves a second read (several finds came that way); cap requests per host IP, not per domain (all Shopify shops share one 429 block, all GoDaddy sites one timeout, and web.archive.org refuses connections under parallel downloads); a brochure site may keep its shop on a separate `shop.` address; "sold out" can mean "2 or fewer left" at Barnet shops that hide low stock.

**Store status flags:** "!" = a shelf not read for 48 h (`tools/build_store_status.mjs` at deploy → `store_status.json` → `viz/app/store_status.js`; also dashes the item chart; label only,
prices still count), or a store we stopped tracking ("Not currently tracked", by rule). `data/db_scrape_gaps.json` has store keys (`#/stats`) and db-file-name keys (item chart). "?" = may not have what it lists: nothing changes for 45 days, or Liquor Connect does not show it carrying what it lists
(`tools/pull_liquor_connect.mjs`, nightly big run → `data/liquor_connect.json`); verdict worked out at deploy, never hardcoded. A new Alberta store needs `liquorConnect` names in `viz/app/stores.js`. Both: `docs/handoffs/store-status-flags.md`.

**Other provinces (researched 2026-12-24, nothing built):** build plan `docs/handoffs/other-provinces-plan.md`, verdicts `docs/handoffs/other-provinces-store-list.md`,
rejects in `docs/dropped-stores.md`. Lessons that also apply here:
- A shop that refuses the home IP may answer from CI: `source_access.yaml` (direct + VPN) tests access, and `-f read=true -f only=<id>` saves its product list via `tools/read_source_catalogs.js`.
- Saskatchewan shops use their own product codes (0 of 63 matches were the same bottle; Willow Park SK is the exception), and every platform module would read them as BC/AB codes.
- `build_viz_recent.js` ignores a store's first appearance, but `build_email_event_pack.js` does not: a new store emails every unlinked bottle as new. That is wanted: never silence alerts at a launch (owner, 2026-12-24). Link first.
- SAQ stock: trust `availability_front` only. Its in-store flag also counts bottles it is not selling yet.

October's research closed 2026-10-10. Decision document: **`STORE_HUNT_HANDOFF.md`** (repo root); working data `audit/store_hunt/` (gitignored, `round4-strict-counts.md` authoritative for counts). Durable discovery facts (Barnet shop enumeration, gulp.tech, Liquor Connect, DataDome/PerimeterX walls): `docs/store-discovery-notes.md`. How to write an adapter: `docs/writing-store-scrapers.md`.

## Search matching + brand aliases

Search and the linker have SEPARATE tokenizers. Search = `viz/app/search_text.js` (`buildSearchText` / `searchTokens`, matched by `sku.js::matchesAllTokens`):
every token is a SUBSTRING of a group's text (sku, name, url path); a one-character token must be a whole word. Store names and hosts are NOT in that text (2026-12-29: "willowpark.net" + "highlanderwine.com" put gin under "highland park 12"): `findItems` matches them apart, as the store's full name, or its first words when no bottle matches. **`sku.js::tokenizeQuery` and
`normSearchText` feed the link model: changing their output moves link scores.** Tables in `viz/app/search_aliases.js`: two-way bottler / range spellings
(detected on RAW text), and one-way, search-only `PARENTS` (`springbank` finds Longrow; never use it for linking). No regex lookbehind in `viz/app` (older iOS
Safari fails to load the app). After any edit run `node tools/check_search_aliases.mjs`, which also checks that search finds every bottle `#/stats` counts for the
bigger bottlers. The LINKER has its own curated alias list (`viz/app/linker_page/brand_aliases.js`, rebrands + bottler abbreviations; owner 2026-10-24: these may
feed linking). Owner principle: prefer a broader match. Detail: `docs/gm-search-aliasing.md`.

## Tech Stack

- **Node.js 18+** required (uses global `fetch`). No npm install needed — there are no npm dependencies.
- **CommonJS** (`require`/`module.exports`) throughout the tracker source.
- **No build step** for anything — tracker runs directly, viz SPA uses native ES modules.

## Cloudflare connectors (MCP): personal account only

Spirit Tracker's workers, KV and D1 are on the owner's PERSONAL account, id `a53d0d3cb40662b52e001ffd082d2f1f`. Use only the `cloudflare-personal` connector
(`mcp__cloudflare-personal__*`, set up for this project 2026-12-29), and only to read: logs, CPU figures, D1 `SELECT`s. Deploys go through `~/spirit-tracker-api`'s GitHub workflow and
the owner runs migrations. Never use the plugin's connector (`mcp__plugin_cloudflare_cloudflare__*`): it is the owner's WORK account (Text Groove).
If `cloudflare-personal` is missing or signed out, stop and ask the owner to run `/mcp`; do not fall back to the work one.

## Two Subsystems

| Subsystem | Location | Description |
|-----------|----------|-------------|
| Tracker/scraper | `src/`, `bin/tracker.js` | Node.js web scraper |
| Viz SPA | `viz/` | Vanilla JS single-page app |

See `src/CLAUDE.md` and `viz/CLAUDE.md` for subsystem-specific details.

## Running the Tracker

```bash
node bin/tracker.js                           # all stores
node bin/tracker.js --stores sierra_springs   # one store
node bin/tracker.js --stores kwm,bcl          # multiple stores
node bin/tracker.js --debug --maxPages 3      # debug with page cap
```

Exit code `3` = no meaningful changes (normal, not an error). It needs `data/sku_collisions.json`
next to `data/db/` and throws without it, so run it from `.worktrees/data`. Test scrapes go to a staged copy,
never the worktree: `DATA_DIR=<stage>/data/db REPORT_DIR=<stage>/reports` (collisions, links, hidden at
`<stage>/data/`); without `REPORT_DIR` reports land in the main checkout.

## CI / Automation

Detail (schedule measurements, retry mechanics, commit-message format): `docs/ci-and-run-observability.md`.

- **Pages builds from the `data` branch** (`pages.yaml`: push to `data`, `ref: data`). Viz code pushed to `main` goes live only after the next tracker run merges main into data (or a hand `gh workflow run cron_tracker.yaml`). Merging main into data by hand puts new viz code live beside the last run's Release files: if the page needs a new field it breaks until the next run (`gone in undefinedd`, 2026-12-29). A run that finds no store changes stops early and rebuilds no stats, so a stats change can wait for a later run. The workflow's STEPS come from `main` at once, though: a new step that calls a new script fails (`Cannot find module`) on any deploy triggered by a tracker run that started before the push. It heals on the next run; do not re-run the failed deploy. Alert emails still go out when a deploy fails, so their links can be ahead of the site (owner: fine).
- `.github/workflows/cron_tracker.yaml` is **dispatch-only**. Its clock is a Cloudflare Worker cron in `~/spirit-tracker-api` (`src/tracker_schedule.ts`, `crons = ["25,48 * * * *"]`) matching Pacific wall time, POSTing `workflow_dispatch` with secret `GH_DISPATCH_TOKEN`. Do not move it back to GitHub `schedule:` (2-5 h late, 31% never fired).
- **Big** (all stores, direct) 23:25 / 11:25 PT; **Small** (sierra_springs, craft_cellars, colordevino, liquorama, zyn, highlander, whiskydrop, maltsandgrains, canadianliquor, bsw, thecrowncellars, liquorano, wowliquor, alwaysliquor, mixtale, beaconlanding, baseline, liquorexoutlet, silversprings, lime, vinearts; VPN) :48 before 03/06/09/15/18/21 PT.
- **Which stores go on the small run:** `docs/small-scrape-candidates.md` (2026-12-21: allocated-bottle list checked against stock history, ranking, re-run recipe; launch-store half provisional until a re-run after ~2027-01-10). With the original 8 stores the scrape was only ~88 s of a 15-23 min small run (five stores in parallel, so the slowest store sets it); the rebuild is the rest (`build_viz_index` ~10 min).
- **One-shot failed-store retry:** non-empty `[[FAILED-STORES]]` → workflow re-dispatches itself for those stores with `is_retry=true` and the opposite `vpn`; no recursion; `concurrency: tracker-cron` queues it (`queue: max`: up to 100 runs wait; the default cancels the waiting run when a newer one arrives).
- `scripts/run_daily.sh` order: set up/repair worktree → pull `data` + merge `main` → tracker → `tools/build_*.js` → re-encode embeddings with the FIXED checkpoint (no retrain; `tools/linker_ml/CLAUDE.md` §"Shipping the checkpoint") → `auto_link_classify.mjs --since 25` → rarity → Release uploads → commit + push `data` → trigger Pages deploy + email pack.
- **Embedding freshness is asserted, not assumed:** every SKU in the run's `sku_texts.jsonl` must have a vector in the shipped file; skips print `WARN`. The venv cache is salted with `python -VV` and validated. A month-long silent freeze happened once: `docs/history-stale-embeddings-incident.md`.
- Commit messages encode run health: first line `run: <ts>` plus ` | FAILED(n): Store | Label; …` (from the tracker's `[[FAILED-CATEGORIES]]` sentinel); body has a `runner: ip=… run_id=…` line plus one `failed: Store | Label: reason` line per failure (from `[[FAILED-REASON]]` sentinels; review with `git log origin/data --format=%B | grep '^failed:' | sort | uniq -c`). A run where everything fails writes no commit. ` | STUCK(n)` = a category guarded for 20+ h; the first such run also fails the workflow's last step (once per breakage), after everything has shipped, so a red run may be only that alarm.

## Fast lane (newsletter drops)

A store newsletter to a data commit and an alert in minutes, outside the run queue. Built 2027-01-01; how it works and what is open: `docs/handoffs/email-triggered-scrapes.md` §"As built".
Watcher in `~/spirit-tracker-api/src/drops/` → `fast_lane.yaml` → `scripts/fast_lane.sh`. To explain a missed drop: `node scripts/why_missed.mjs <address part>` in the API repo.

- **Runs overlap now.** Anything that commits to `data` must push with `tools/push_data_commit.js` (merges per listing; a text merge always conflicts on `updatedAt`). A new committed file under `data/` needs a rule in its
  `mergeFile`, or two runs changing it at once throw. Test: `node tools/check_push_merge.js`.
- The other run's tip is the merge's FIRST parent: the email pack diffs against it. Code that walks data history must use `--first-parent`, or an overlap reads as "sold out and back".
- Dispatch emails with the run's own `data_sha`, never the branch tip, through `scripts/ship_data.sh`.
- `| EMAIL: ` in a commit's first line is load-bearing: `tools/lib/email_commits.js` finds those commits to replay them into the price history and `index.json`. They skip the index, embeddings and linker.
- **The store's scraper decides what the fast lane saves** (2027-01-02): `tools/lib/kept_by_scraper.mjs` runs the real scraper on only the seen bottles (`ctx.takeDiscovered` in `finalize.js`), with the collections the Worker got from Shopify's
  Storefront API. Never add a price, name, word or type rule there or in the Worker: a second opinion saves what the scan then removes, and both get emailed. The Worker only compares collections with the ones each scraper reads
  (`shelves` in `lookup/store-<key>.json`, found by running the scraper). A scraper that reads web pages or a search service needs `itemFromShopify` on its store object. After changing a Shopify adapter run `tools/check_kept_rule.mjs`; against real shops: `check_kept_rule.yaml`.
- A Shopify store whose prices include GST sets `gstIncluded: true` on the STORE object (read by the adapter and `apply_sightings.mjs`).
- Quiet drops between scrapes start the fast lane too (2027-01-02): one "what changed last?" request per Shopify shop from the Worker; `hot_pages.yaml` for the rest, whose page list (`tools/lib/hot_pages.mjs`) is picked by repeated quick sell-outs, never by name or rarity alone. Keep requests low: one small question first, read more only when the answer moved (owner).
- Alerts from the fast lane do not wait for the site build: `tools/tell_site.mjs` gives the saved rows to the Worker and `viz/app/fresh.js` adds them to the page. Keep `addRows` shared with `tools/patch_index.js`.
- **No save and no alert without linking first (owner, 2027-01-02).** A new listing is linked by `scripts/link_new.sh` and committed with its link; the email pack throws on one that was not judged. Status and dry run: `docs/handoffs/link-before-save.md`.
  - Judging a new listing alone is not exact: other recent unlinked listings compete for the same group, so `pairs.mjs --only` judges those too.
  - Keep the cache keys in `.github/actions/linker` equal to those in `cron_tracker.yaml`.
  - `index.json` rows name a shop by `storeLabel`; `store` is the web address, which a dozen Barnet shops share.
- Barnet shops: `tools/check_stock_counts.mjs` asks each one how many spirits it lists every 15 min; a rise starts a real scan. `VPN_STORES` in `hot_pages.yaml` must match `VPN_FIRST_STORES` in `cron_tracker.yaml`.
- Second VPN key: secret `PROTONVPN_WG_CONF_FAST`, only for `fast_lane.yaml`'s own VPN queue.

## Link audits (`scripts/audit_new_listings.js` and friends)

Hand-run tooling, deliberately NOT in `run_daily.sh`/CI; nothing here writes links automatically except an explicit `--apply`. Link QA is two pillars: (A) CI auto-classify (free, every scrape) and (B) periodic AI-agent audits (expensive) whose job is to correct AND improve A. Audits are label-production runs over the WHOLE catalog: `ignore` ops (hard negatives) are worth as much as `link` ops, and coverage beats speed. **Do not paper over CI's weaknesses inside the audit** with mechanical screens (an independent-bottler screen was rejected); mechanical vetoes, if ever wanted, belong in `auto_link_classify.mjs`.

**Read before any audit:** `docs/audit-runbook.md` (operating manual: pipeline, CLI, decision protocol, proposal schema, coverage contract), `docs/audit-full-library-plan.md` (state + measured agent cost), `docs/audit-campaign.md` (rolling campaign), `data/sku_link_policy.md` on the DATA branch (human-owned judgement rules; agents propose amendments, never apply), `docs/audit-search-and-scale-plan.md`, `docs/audit-search-review.md`. All findings, measurements, funnels, CLI detail and history: `docs/linker-audit-findings.md`.

Pipeline: stage 1 generator writes a rich file → stage 1.5 `--from <rich>` views/deep-dives (`--compact`, `--ultra-compact`, `--id/--sku/--cluster/--pair`, no re-scoring) → stage 2 agent proposal → stage 3 `tools/apply_audit_proposal.js` (dry-run default, `--apply` writes, NEVER commits). Uses the LIVE ranker, so every score equals production. Outputs go to `audit/` (git-ignored).

Hard rules:
- **Always pass `--since` explicitly** (`--since 1970-01-01` for any large pass: ~10 min); the default window is 12.7% of the library and once produced a false "found nothing". Always pass an explicit `--out`.
- **Refresh `index.json`, `viz/data/skus/**` and `viz/data/sku_embeddings.json` from their Release assets before every generate** (pulling `data` refreshes none), and check the asset's `updatedAt` (`gh release view embeddings-latest --json assets`). A material `no-embedding` hint rate means a stale file: re-encode rather than judge those pairs.
- `featurize.mjs` reads `process.env.DATA_WORKTREE` at module load; set it before importing (the audit script is CJS and dynamically imports the `.mjs` modules).
- **Pin gotcha:** `storedConfidence >= 1e8` is a deterministic SMWS floor-pin, not a probability; never flag a pinned pair for unlinking.
- `need-unlinks` is below-bar only; link precision is audited only by a complete slice reading `vl[]` on every row. `prob` does not rank wrongness inside a band: pick the band, read every row. Above-bar is weak evidence (0.95–0.99 pilot: 10.5% wrong).
- **Ignored pairs never re-enter the candidate pool**, so a wrong ignore is effectively permanent; keep the ignore-emission rule tight (owner: leave as-is).
- `--limit-pairs` biases toward flagged pairs; never cap a trust-nothing slice or infer population stats from a capped page.
- Run `node tools/validate_proposal_skus.js --proposal <file> [--fix]` before every apply (keep catalog `id:` form). **Merge concurrent proposals first** (`tools/merge_audit_proposals.js`). **Commit an applied proposal before the next cron run** (CI cannot see uncommitted ignores; a `git pull` over the dirty file drops them; recover by backup → clean pull → re-apply, idempotent).
- Audit existing links group-major (`tools/audit_link_group_slice.js`); cap row-major orphan batches at ~200 KB; agent slices ~700 KB end near 50% context (soft limit).
- `unlink` writes an ignore by default; pass `"ignore": false` only when severing to contain collision damage (better: split the sku). Removing A–B is a no-op if A–C–B still connects them; the applier reports `ineffectiveUnlinks[]` and withholds their ignores. A wrong `merge-auto` edge is removed with `unlink-auto`.
- A cross-store SKU collision has no link to remove: report it in `dataQuality[]` (`{sku, store?, issue}`) and fix it with a collision split.
- `pairs[].pol` (`size:` / `store-exclusive:` markers) is a marker, never a verdict.
- **A "review the recent SKUs" audit means BOTH misses and bad links.** Misses: run every generator whole-catalog, then keep only union pairs touching a group with a listing first seen in the window (`audit/recent-2026-11-10/filter_recent.js`). Bad links: ship every group touched by a link made in the window WHOLE to the judge; an edge-only view (the two linked skus) missed most of them. Judge prompts (conf AND rest) must carry the policy's Bundles rule (a combo holding an allocated bottle links to it). **Apply bad-link fixes before judging misses**: a wrong link poisons the group summaries the miss judge reads (2026-12-18: Haiku proposed a permanent ignore of the correct Bowmore Batch #2 link). Judge waves on partial generator output (`audit/recent-2026-12-18/wave.sh <wave>` dedupes against judged keys); a wave of ~50 pairs is cheaper judged inline than by agents. Reports: `docs/audit-2026-11-10-recent-skus.md`, `docs/audit-2026-12-18-recent-skus.md`. **Deferred pairs** (undecidable / low-confidence / price-only / transitive-conflict, left unlinked at the 2026-12 store launch): `docs/deferred-link-review.md`; re-judge from there.
- Known skew (unfixed, needs a retrain): `featurize.mjs` names an aggregate by its first LIVE listing, while `catalog.js::selectBestDisplayInfo` sorts by name rank (bundle names like `DUO`/`Combo`/`5YR & …` and letterless names last) → tier → photo → longest name. Do not add comments claiming parity.

Status (2026-12-26, after the linker v2 label fixes and the Borderline split repair): links 9,209, ignores 95,926, collision entries 158, hides 1,770. Pairs still open from the 2026-12-24 review: `docs/deferred-link-review.md`. When titles are too vague to judge, use label photos and barcodes (`docs/audit-runbook.md` §"Label photo and barcode evidence") (before the launch: 6,615 / 72,085 / 40 / 949; the 2026-12-18 recent-SKU audit `docs/audit-2026-12-18-recent-skus.md` holds the auto-linker improvement backlog). As of 2026-10-24: whole-catalog undecided-pair pass DONE (r7 + r8 residue applied); final campaign retrain = round 5; new-listing error analysis, the 7 group title features (`x*`) and the retrain `tools/linker_ml/out/ship-2026-10-24/` are SHIPPED (main `eb22ba491f`, data `6ba34ad333`, 2026-10-24; detail in `tools/linker_ml/CLAUDE.md` §"2026-10-24"). Ship order for any retrain: label fixes on data → code on main → `gbt_model.json` on data.

## Scripts (`scripts/`)

| Script | Purpose |
|--------|---------|
| `run_daily.sh` | Full orchestration: scrape → build viz → commit → push |
| `audit_new_listings.js` | Agent-facing audit generator + view/deep-dive tool (see §"Link audits"; runbook `docs/audit-runbook.md`) |
| `vpn_up.sh` | WireGuard/ProtonVPN egress bring-up for CI |
| `cron_setup.sh` | Install local cron jobs (idempotent) |
| `bootstrap_clone.sh` | Initial clone setup |
| `repo_setup.sh` | Configure repo settings |
| `repo_reset.sh` | Reset utility |

## Tools (`tools/`)

Post-processing scripts run by `run_daily.sh` after the tracker operate on the data worktree (not the main checkout):

| Tool | Purpose |
|------|---------|
| `build_viz_index.js` | Generate `viz/data/index.json` (Release asset) |
| `build_viz_commits.js` | Commit manifest `db_commits.json` (not committed; must run before `build_viz_index.js`) |
| `build_viz_recent.js` | Build `viz/data/recent.json` (Release asset) |
| `build_viz_sku_cache.js` | Per-SKU price event files `viz/data/skus/{sku}.json`. Incremental; `--full-reindex` walks full git history. Run from `.worktrees/data/`. Ships as the `skus-latest` tarball |
| `build_viz_rarity.mjs` | `viz/data/rarity.json` (Release asset); `--explain "<words>"` prints the reasons for a score |
| `build_viz_stats.mjs` | `#/stats` data file (§"`#/stats`"); every run, AFTER `auto_link_classify.mjs`; `--record` (big runs) keeps the monthly copy |
| `check_stats.mjs` / `check_stats_lists.mjs` | **Hand-run** tests of the stats rules / checks of the index and brand lists |
| `build_common_listings.js` | **Hand-run**: top-N product lists by region (all/bc/ab); input to `rank_discrepency.js` |
| `build_email_event_pack.js` | Package email event bundles |
| `build_public_api.mjs` | **Deploy-time** (`pages.yaml`): public data files + search lookups (§"Public API") |
| `auto_link_classify.mjs` | CI auto-linker (§"Auto-Link Classification") |
| `apply_audit_proposal.js` | **Hand-run, write-only** proposal applier; shares `src/utils/sku_links_file.js` (dedupe + single-line serialization) with `viz/serve.js` |
| `audit_classical_pairs.mjs` | **Hand-run** page-parity classical similarity (retired `#/link-rapid` scoring) over every store-name variant; ~100 s; input to `audit_undecided_pairs.js --classical` |
| `audit_undecided_pairs.js` | **Hand-run** whole-catalog undecided-pair batches (`--classical` ∪ `--from` rich-file pairs, or `--union` from `audit_coverage_check.js --union-out`, minus grouped/ignored); `--compact` writes one summary per group (~1.2K Haiku tokens/pair vs ~2.9K); `--collect <dir>` merges decisions and needs a dir holding ONLY judged batches. Prompt `tools/audit_undecided_prompt.md` |
| `audit_campaign.js` | **Hand-run** rolling audit campaign (`mine`/`next`/`mark`/`coverage`/`collect`/`round-close`; local retrains never shipped). Manifest `audit/campaign/manifest.json`, prompt `tools/audit_campaign_prompt.md` |
| `audit_search.mjs` / `audit_search_core.mjs` / `audit_search_eval.mjs` | Audit search CLI, union blocking index, recall harness |
| `mine_sku_aliases.mjs` | Alias miner → `viz/app/linker_page/sku_aliases.js` (blocking only, never a verdict) |
| `validate_proposal_skus.js`, `merge_audit_proposals.js`, `audit_link_group_slice.js`, `audit_ignore_slice.js` | Audit helpers (see §"Link audits") |
| `validate_sku_collisions.js`, `detect_sku_collisions.mjs` | Collision-split validator / candidate census |
| `check_search_aliases.mjs` | Search-alias regression check |
| `check_store_registry.mjs` | Every adapter's `name` must resolve to its own `viz/app/stores.js` id (an unknown label kills the item chart), region matches, no alias collisions, local logo present. Gate for adding a store |
| `diff_report.js` | Compare two report files |
| `discover_bad_skus.js` | Find synthetic (`u:`) SKUs that need repair |
| `rank_discrepency.js` | **Hand-run**: BC vs AB ranking discrepancies; run `build_common_listings.js` for `bc` and `ab` top 1000 first |
| `dedupe_skulinks.js` | Deduplicate SKU link entries |
| `backfill_db_created_at.js` | One-time: stamp `createdAt` on every `data/db/*.json` from its first git commit. Run from `.worktrees/data/`. Idempotent |
| `onboarding_stage.sh` | **Hand-run** (`bash tools/onboarding_stage.sh <staged db files>`): staged data worktree for a new-store wave's pre-onboarding link audit (no `.git`, Release assets, re-encode with the Release checkpoint); prints each audit tool's `--root`/`DATA_WORKTREE` flag. See `STORE_ONBOARDING_PLAN.md` Stage 1.1 |
| `stamp_pwa.js` | **Deploy-time only** (`pages.yaml`): stamps PWA build hash + precache list into the site artifact. Never commit a stamped file. See `viz/CLAUDE.md` §"PWA" |

## Linker evaluation + learned classifier

Overview, harness description and history: `docs/linker-eval-and-ml-overview.md`.

**Linker v2 (`tools/linker_v2/`, how it works and how to retrain: its `README.md`; live since the 2026-12-27 11:25 run):** judges every unlinked listing of the last 25 days
against all its candidate groups together, with a small title reader (MiniLM, ~91 MB). `run_daily.sh` runs it before `auto_link_classify.mjs --v2`, which writes the links (`source: "linker-v2"`)
and keeps the old ranker for listings that already have links. Model = Release `linker-v2-<VERSION>`; upload it BEFORE pushing a new `VERSION`. No model or a crash = a `WARN` and the old linker does everything.
Nov-Dec 2026 arrivals, trained only on older data, scrape conditions: 85.6% of the matches linked, 3 of 618 marked wrong (old linker 62.0%, 1). Adds 3-4 min per run while the launch-week listings are
younger than 25 days. Scoring runs twice, because unlinked copies of one new bottle otherwise look like rivals and stay under the bar (matters at store launches). **Next review due ~2027-01-04 to 01-10: `docs/handoffs/linker-v2-next-review.md`** (steps, baseline, waiting label fixes). Full history: `audit/linker-v2-2026-12-24/PROGRESS.md` (local).
**No Claude or other agent in CI (owner, 2026-12-26):** the linker must do it alone; agents only label data and run hand-started reviews. Models that run in the scrape must be micro (MiniLM class; owner, same day). Lessons:
- A new source name for CI links must be added to `CI_SOURCES` in `scripts/audit_new_listings.js` and to `tools/audit_link_group_slice.js`, or reviews take those links for hand-made ones.
- Two blind judges can be wrong together. Check the store feed's ABV and a full-size label photo before a split or an ignore, and never split a code on a title alone.
- A listing cut out of a wrong group gets re-homed by CI on its next run, vague titles included: link it to its right group in the same batch.
- Listings arriving under a known code are never compared with that code's title; under 2% of codes carried two products.
- Never split a code on price alone: Borderline launched with 750 mL prices on five small bottles, corrected them 12-25/26, and the splits had put 200 mL and 375 mL prices in the 750 mL groups. `splitprice.py` in that folder's `scripts/` finds split listings whose price fits the original code's group.
- Heavy local jobs: one at a time through that folder's `scripts/run_safe.py` (two at once crashed the laptop, 2026-12-25).
- Storing size, ABV and barcodes on every listing (planned, not built): `docs/handoffs/listing-size-abv.md`.

- **`tools/linker_eval/CLAUDE.md`** — iteration guide for the deterministic scorer (AUC+, auto-link thresholds, measure-risk-before-adding-a-rule, safe vs dangerous discriminators). `tools/linker_eval/TECHNICAL_REPORT.md` is the canonical scorer spec: **update it whenever the scorer changes.** `tools/linker_eval.mjs` (eval harness, imports the live `viz/app/linker_page/suggestions.js`; re-run on every scorer change), `tools/linker_outliers.mjs` (label QA).
- **`tools/linker_ml/CLAUDE.md`** — the retrain guide for the GBT blend (`gbt_model.json`, run live via `viz/app/linker_page/gbt.js`; logistic `blend_weights.js` fallback) + 13 group features + fine-tuned MiniLM embedding. **After every retrain, re-release the checkpoint** (§"Shipping the checkpoint", Release asset `model-ft-<MODEL_VERSION>`) so CI's re-encode uses the new weights. Headline metric: recall at ≥99% precision (honest 2026-10-09: 45% new-listing, 85% existing-listing); train/val split by canonical group.
- Labels (`sku_links.json` links + ignores) are ground truth; linker ML excludes noTrain pairs and `sku_hidden.json` SKUs.

**How to REPORT benchmark results to the user (required format).** Never paste raw harness text; re-render as Markdown tables, showing every requested row, prose before/after welcome. Three tables in order:
1. **Headline metrics** — `Metric | Value | Floor / note`: AUC+ (vs hard negatives) with its trivial shared-word floor, AUC vs ignores, auto-link thresholds for 95% and 99% precision (with recall).
2. **15 worst false positives** (ignored pairs scored high) — `# | Algo | Expected | SKU A | Name A | SKU B | Name B | Why`, Expected = `IGNORE`.
3. **15 worst false negatives** (linked pairs scored low) — same columns, Expected = `LINK`.

Always include raw SKUs and a short "Why" per row (size variant / one-sided age / SMWS-code-lost / possessive-brand / probable-mislabel …); flag suspected mislabels explicitly.
