# Post-launch handoffs (written 2026-12-21)

Self-contained prompts for separate sessions after the 2026-12-20 store launch. Each one stands alone: paste it
into a fresh session. Standing rules that apply to all of them are in the global and repo CLAUDE.md (no commits:
hand the owner `git add` commands; read the usage meters before any agent; headless browsers only).

## 1. `#/stats` rework plan (planning only)

> Plan a rework of spirit-tracker's `#/stats` page for ~110 stores. It was built for 36: it draws one line per
> store, which is unreadable now, so since the 2026-12-20 launch its nav tab and search-page button are greyed
> out (`viz/app/components/bottom_nav.js` `STATS_DISABLED_TITLE`; the route still works by direct address).
> Read first: root `CLAUDE.md` §"`#/stats` series bundles", `docs/stats-series-bundles.md`, `viz/CLAUDE.md`
> (Charts, price filter row, mobile design system: 80% of use is phones), `viz/app/stats_page.js`,
> `viz/app/stats_page/stats_chart.js`, `tools/build_viz_stats_series.js`.
> Starting proposal to test against the data, not a decision: replace per-store lines with a few aggregate
> lines (median, cheapest, BC vs AB); a short "biggest movers" list (stores and items); and an optional overlay
> of up to ~5 chosen stores. Find out what the existing bundles (`reports/common_listings_*` history) can
> already answer and what would need a new build step; keep the "absence is `null`, never forward-filled" rule.
> Deliverable: a plan doc at `docs/stats-rework-plan.md` with a phone and a desktop mockup (static HTML or
> ASCII), the data each view needs, build-tool changes, and an effort estimate. Ask the owner (AskUserQuestion)
> before choosing between views. Do not edit `viz/app/stats_page.js` or any tool yet.

## 2. Which stores belong on the small (frequent) scrape

> spirit-tracker scrapes all ~110 stores twice a day ("big" runs, 23:25 / 11:25 PT) and 8 stores six more times
> a day ("small" runs: `STORES_SMALL_DEFAULT` in `.github/workflows/cron_tracker.yaml`, currently sierra_springs,
> craft_cellars, colordevino, liquorama, zyn, highlander, whiskydrop, maltsandgrains; ~16 min per small run, and
> they go through the VPN). The point of a small run is to catch stores that casually list allocated bottles
> (Springbank, Chichibu, rare bourbon, Ichiro's Malt & Grain at 5 Vines, ...) that sell out within hours.
> Goal: a ranked recommendation of stores to add (and any to remove), with evidence per store.
> Evidence sources:
> (a) Our own history: `data/db/*.json` on the data branch holds every listing ever seen, `removed: true` once
> gone, and the git history of `data/db/**` is the price/stock history (`tools/build_viz_sku_cache.js` and
> `viz/data/skus/**` from the `skus-latest` Release asset already turn it into per-sku events). For each store,
> count allocated-type listings that appeared and went out of stock within ~48 h, and how often. The 36 stores
> tracked before the launch have months of history; the 79 launch stores only have data since 2026-12-20.
> (b) Out-of-stock listings on the stores' own sites, which tell you a store HAS carried Springbank etc. even
> before we saw it in stock: many Shopify / WooCommerce shops keep sold-out products listed (Shopify
> `/products.json` has `available`; the Woo Store API has `is_in_stock`), and most Barnet shops return sold-out
> rows (`on_hand` 0, `available_for_sale` false) that `src/utils/barnet.js::barnetItemToTracked` drops. Query
> those directly with a small read-only script; do not change any adapter.
> Define "allocated" with a brand/expression list you write down and show the owner (Springbank / Kilkerran /
> Hazelburn / Longrow, Chichibu, Ichiro's, Port Ellen, Brora, Blanton's, Weller, Pappy, Stagg, EH Taylor, Four
> Roses LE, Michter's 10+, SMWS, cask-strength single casks ...); ask before finalising it.
> Weigh each candidate against its scrape cost (seconds per run from the run logs:
> `gh api repos/brennanwilkes/spirit-tracker/actions/jobs/<id>/logs`), because every store added lengthens all
> six daily small runs. Note which stores need the VPN (root `CLAUDE.md` §"Datacenter-IP Blocking").
> Deliverable: `docs/small-scrape-candidates.md` with the ranking, evidence, and the exact
> `STORES_SMALL_DEFAULT` change; re-run the new-store half after ~2027-01-10 when they have 3 weeks of history.
> Don't edit the workflow yourself; give the owner the change.

## 3. Device check of the post-launch UI (DONE, owner 2027-01-01)

> Verify spirit-tracker's post-launch UI on the live site (https://spirit.codexwilkes.com) at desktop
> (1280 px, mouse), iPad (820 px, coarse pointer) and iPhone (390 px, coarse pointer), light and dark themes.
> Check: `#/stores` "Recommended" section above the city lists and store search ("KWM", "coop", a typo like
> "Legasy"); item pages' store list "show more"; the filter chips; the greyed-out Stats tab and its tooltip; and
> on a shortlist page (`#/shortlist/<uuid>`) the new "Public" button that opens `#/shortlists`. Read
> `viz/CLAUDE.md` (mobile design system, `--nav-space`, PWA notes) first. Use headless Brave over CDP with
> `--headless=new`, its own `--user-data-dir` and `--remote-debugging-port=0` (global CLAUDE.md), emulate the
> viewports, and screenshot each check. Report problems with screenshots and a proposed fix; fix only clear
> CSS/layout bugs, and list the files changed. Close every browser you start before finishing.

## 4. Link review and brand pass (DONE 2026-12-22: `docs/deferred-link-review.md`)

> Two link-quality passes for spirit-tracker after the 2026-12-20 store launch. Read root `CLAUDE.md` §"Link
> audits" and `docs/audit-runbook.md` first; quote every agent plan in 5h % and weekly % before launching.
> (a) Undecided pairs: `docs/deferred-link-review.md` (3,684 pairs from the launch), plus the 240 same-name pairs
> found after launch and the 6 held-back Co-op re-key rows (vessel Bacardi Spiced; tudor Captain Morgan Spice and
> Skrewball; liquorama Captain Morgan White; liberty Shelter Point Ripple Rock; bsw Sailor Jerry 1.14 L; see
> `audit/onboarding/s5/launch/repair-2026-12-20/`; the 240-pair sweep was in a session scratchpad and may need
> regenerating by matching identical normalized names across groups).
> (b) Brand-by-brand pass over unique (single-store) listings from the launch stores, owner's examples: Macallan,
> Jameson, Johnnie Walker, Old Forester 1897/1910/1920 375 mL, Tallant Port Charlotte PC14, Midleton Very Rare,
> Nikka Miyagikyo/Yoichi limited, Michter's US*1 Barrel Strength Rye, Glenlivet 20 Small Batch, Shenk's
> Homestead. `audit/onboarding/s5/unique_new.js --in-stock --sections` lists them.
> Judge bad links on whole groups, not endpoints; apply fixes with `tools/apply_audit_proposal.js` to
> `.worktrees/data` and hand the owner the `git add` command before the next big run (23:25 / 11:25 PT).
