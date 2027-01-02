#!/usr/bin/env bash
set -euo pipefail

# --- parse wrapper args (only --debug for now) ---
DEBUG=0
FORWARD_ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug)
      DEBUG=1
      shift
      ;;
    --) # stop parsing; forward the rest
      shift
      while [[ $# -gt 0 ]]; do FORWARD_ARGS+=("$1"); shift; done
      ;;
    *)
      # keep unknown args to forward (or error if you prefer)
      FORWARD_ARGS+=("$1")
      shift
      ;;
  esac
done

# viz/data/* artifacts are no longer Git LFS-tracked (see .gitattributes). The data branch's
# HISTORY still contains old LFS pointer blobs, and our LFS bandwidth budget is exhausted, so any
# smudge attempt (worktree add / pull / merge / checkout) against those old pointers would fail
# the whole run. Skip smudge entirely: the build tools below regenerate every derived file from
# data/db/** (plain git) and re-add it as a normal blob, so we never need real LFS bytes.
export GIT_LFS_SKIP_SMUDGE=1

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MAIN_BRANCH="${MAIN_BRANCH:-main}"
DATA_BRANCH="${DATA_BRANCH:-data}"
WORKTREE_DIR="${DATA_WORKTREE_DIR:-$REPO_ROOT/.worktrees/data}"

# Run mode: big (full catalog) vs small (subset). Set by cron_tracker.yaml from the plan step.
# Defaults to big (a local run behaves like a full run). Big runs also keep the monthly #/stats copy.
# Key on MODE, NOT on empty STORES: the one-shot retry dispatch passes mode=big with a stores override.
MODE="${MODE:-big}"

NODE_BIN="${NODE_BIN:-}"
if [[ -z "$NODE_BIN" ]]; then
  NODE_BIN="$(command -v node || true)"
fi
if [[ -z "$NODE_BIN" ]]; then
  echo "ERROR: node not found in PATH" >&2
  exit 1
fi

cd "$REPO_ROOT"

git rev-parse --is-inside-work-tree >/dev/null

# Ensure data branch exists.
if ! git show-ref --verify --quiet "refs/heads/$DATA_BRANCH"; then
  echo "ERROR: data branch not found: $DATA_BRANCH" >&2
  exit 1
fi

# Create/repair worktree for data branch.
git worktree prune >/dev/null 2>&1 || true

# If the dir exists but isn't a valid worktree checkout, remove it properly.
if [[ -e "$WORKTREE_DIR" && ! -e "$WORKTREE_DIR/.git" ]]; then
  rm -rf "$WORKTREE_DIR"
fi

# If the worktree directory is missing, add it (force is safe after prune).
if [[ ! -e "$WORKTREE_DIR/.git" ]]; then
  mkdir -p "$(dirname "$WORKTREE_DIR")"
  git worktree add -f -q "$WORKTREE_DIR" "$DATA_BRANCH"
fi

cd "$WORKTREE_DIR"

REMOTE="${REMOTE:-origin}"

# Update remote refs
git fetch -q "$REMOTE"

# Pull latest data branch from remote (merge commits allowed)
if git show-ref --verify --quiet "refs/remotes/$REMOTE/$DATA_BRANCH"; then
  git pull -q --no-edit "$REMOTE" "$DATA_BRANCH"
fi

# Merge latest main from remote into data
if git show-ref --verify --quiet "refs/remotes/$REMOTE/$MAIN_BRANCH"; then
  git merge -q --no-edit "$REMOTE/$MAIN_BRANCH"
fi

# Run tracker (writes data/db + a plain report file in reports/)
TRACKER_ARGS=("${FORWARD_ARGS[@]}")
if [[ -n "${STORES:-}" ]]; then
  TRACKER_ARGS+=(--stores "${STORES}")
fi
if [[ $DEBUG -eq 1 ]]; then
  TRACKER_ARGS+=(--debug)
fi

# Tee tracker output so we can lift its [[FAILED-CATEGORIES]] sentinel onto the
# commit first line, while still streaming everything to the CI log.
TRACKER_LOG="$(mktemp)"
set +e
"$NODE_BIN" bin/tracker.js "${TRACKER_ARGS[@]}" 2>&1 | tee "$TRACKER_LOG"
rc=${PIPESTATUS[0]}
set -e

# Surface failed store KEYS so CI can fire a one-shot retry on a fresh runner
# (new egress IP). Emitted even on a no-op run (rc=3), so failures that produced
# no committable data still get retried. Empty when nothing failed.
FAILED_STORES="$(grep -aoE '\[\[FAILED-STORES\]\].*' "$TRACKER_LOG" | tail -n1 | sed -E 's/^\[\[FAILED-STORES\]\] ?//')"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "failed_stores=${FAILED_STORES}" >> "$GITHUB_OUTPUT"
fi

# Categories the mass-removal guard has held for 20+ hours (src/main.js GUARD_STUCK_MS). ALARM_LINE has
# only the newly stuck ones: the workflow fails its last step on it, after the push, deploy, emails and retry.
STUCK_LINE="$(grep -aoE '\[\[STUCK-CATEGORIES\]\].*' "$TRACKER_LOG" | tail -n1 | sed -E 's/^\[\[STUCK-CATEGORIES\]\] ?//')"
ALARM_LINE="$(grep -aoE '\[\[ALARM-CATEGORIES\]\].*' "$TRACKER_LOG" | tail -n1 | sed -E 's/^\[\[ALARM-CATEGORIES\]\] ?//')"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "alarm_categories=${ALARM_LINE}" >> "$GITHUB_OUTPUT"
fi

if [[ $rc -eq 3 ]]; then
  echo "No meaningful changes; resetting worktree and skipping commit." >&2
  git reset --hard -q
  git clean -fdq -- reports data/db data/db_last_scraped.json data/db_scrape_gaps.json viz/data
  exit 0
fi
if [[ $rc -ne 0 ]]; then
  exit $rc
fi

# Build viz artifacts on the data branch
# db_commits.json is not committed, and build_viz_index.js reads it (without it every listing looks first seen today),
# so it is built first.
"$NODE_BIN" tools/build_viz_commits.js
"$NODE_BIN" tools/build_viz_index.js
"$NODE_BIN" tools/build_viz_recent.js
# viz/data/skus/** is NOT committed — it ships as a Release asset (tag skus-latest, see the upload
# step below): ~11.8 MiB/mo of git growth for a HEAD-only artifact the SPA fetches once per item
# page. BUT the per-SKU cache is INCREMENTAL: build_viz_sku_cache.js diffs each store's current db
# state against the LAST event in the on-disk cache, so a fresh CI worktree (which no longer
# receives skus from a checkout) must FIRST restore the previous cache from the Release — otherwise
# the incremental build sees an empty cache and treats the whole catalog as brand-new, collapsing
# all history into a single "current state" event.
#
# If gh is missing, the Release has no asset yet (first run), or the download fails, restore is
# skipped and we fall back to --full-reindex (rebuild every SKU from data/db/** git history, which
# is plain git) — the correct, if slower, path. A local worktree whose skus dir already persists
# from a prior run skips the download and uses the on-disk cache directly.
if ! [[ -d viz/data/skus ]] && command -v gh >/dev/null 2>&1; then
  rm -f /tmp/spirit-tracker-skus.tar.gz
  if gh release download skus-latest \
       --pattern 'skus.tar.gz' --output /tmp/spirit-tracker-skus.tar.gz --clobber 2>/dev/null \
     && tar xzf /tmp/spirit-tracker-skus.tar.gz -C "$WORKTREE_DIR/viz/data" 2>/dev/null; then
    echo "INFO: restored skus cache from skus-latest Release for incremental build" >&2
  else
    echo "WARN: could not restore skus cache from skus-latest Release; running --full-reindex instead" >&2
  fi
  rm -f /tmp/spirit-tracker-skus.tar.gz
fi
if [[ -d viz/data/skus ]] && compgen -G "viz/data/skus/*.json" >/dev/null; then
  "$NODE_BIN" tools/build_viz_sku_cache.js
else
  "$NODE_BIN" tools/build_viz_sku_cache.js --full-reindex
fi
# build_viz_rarity.mjs runs AFTER auto_link_classify.mjs below, not here.

# --- Re-encode SKU embeddings with the FIXED fine-tuned encoder (linker page) ---
# Cheap per-scrape vector refresh so newly-scraped SKUs get embeddings WITHOUT retraining weights
# (the encoder + GBT stay hand-trained — see tools/linker_ml/CLAUDE.md). encode.py is deterministic,
# so an unchanged catalog yields byte-identical output → no LFS churn. Scripts run from REPO_ROOT
# (so OUT_DIR + venv resolve in the main checkout) but featurize reads the worktree's fresh
# index/links. Best-effort: a failure must NOT abort the scrape commit (viz falls back to the
# no-embed blend if embeddings go stale). Skips cleanly when the venv/checkpoint aren't present
# (e.g. a plain local run).
PYTHON_BIN="${PYTHON_BIN:-$REPO_ROOT/tools/linker_ml/.venv/bin/python}"
# CI sets LINKER_MODEL_DIR to the Release-asset checkpoint it restored; a local run defaults to
# out/model_ft (where train_embed.py saved it). encode.py reads LINKER_MODEL_DIR from the env.
export LINKER_MODEL_DIR="${LINKER_MODEL_DIR:-$REPO_ROOT/tools/linker_ml/out/model_ft}"
EMB_OUT="$REPO_ROOT/tools/linker_ml/out/embeddings.json"
# Guard on a POPULATED checkpoint dir, not just an existing one: the CI cache can restore an empty
# tools/linker_ml/model_ft, and a bare -d would send encode.py into a guaranteed crash.
if [[ -x "$PYTHON_BIN" ]] && [[ -n "$(ls -A "$LINKER_MODEL_DIR" 2>/dev/null)" ]]; then
  set +e
  "$NODE_BIN" "$REPO_ROOT/tools/linker_ml/build_dataset.mjs" \
    && "$PYTHON_BIN" "$REPO_ROOT/tools/linker_ml/encode.py" \
    && cp -f "$EMB_OUT" "$WORKTREE_DIR/viz/data/sku_embeddings.json"
  enc_rc=$?
  set -e
  if [[ $enc_rc -ne 0 ]]; then
    echo "WARN: embedding re-encode failed (rc=$enc_rc); keeping previous sku_embeddings.json" >&2
  fi
else
  # NOT an INFO. A silent skip here froze the embeddings-latest asset for a month (2026-08-20 →
  # 2026-09-19) while every cron job still reported success: SKUs first seen after the freeze had
  # no vector, the GBT's missing-embedding branch scored them near zero, and the auto-linker +
  # audit went structurally blind on every new listing. Whoever reads a run log must see this.
  echo "WARN: embedding re-encode SKIPPED (no venv at $PYTHON_BIN or empty checkpoint at $LINKER_MODEL_DIR) — sku_embeddings.json is going stale; new SKUs will not be auto-linked" >&2
fi

# sku_embeddings.json is NOT committed (a ~40 MB blob rewritten ~3x/day; see CLAUDE.md "LFS
# removal"). It ships as a GitHub Release asset on a FIXED tag, overwritten each scrape — zero
# git/LFS growth, unmetered CDN download. The browser linker page + ad-hoc tools fetch it from
# there. The worktree copy above is kept ONLY for local consumers (serve.js, eval harness) and is
# excluded from the commit below. Best-effort: needs gh + a token; never aborts the scrape.
if command -v gh >/dev/null 2>&1 && [[ -s "$WORKTREE_DIR/viz/data/sku_embeddings.json" ]]; then
  set +e
  bash scripts/upload_release.sh embeddings-latest "$WORKTREE_DIR/viz/data/sku_embeddings.json" \
    || gh release create embeddings-latest "$WORKTREE_DIR/viz/data/sku_embeddings.json" \
         --title "Latest SKU embeddings" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null
  up_rc=$?
  set -e
  [[ $up_rc -ne 0 ]] && echo "WARN: embeddings Release upload failed (rc=$up_rc); linker page will use the previous asset" >&2
else
  echo "WARN: embeddings Release upload SKIPPED (no gh CLI, or no sku_embeddings.json to upload) — the embeddings-latest asset is now stale" >&2
fi

# Staleness is otherwise invisible: a frozen asset looks exactly like a healthy one, and the
# catalog-coverage shortfall it causes (~4.7% after a MONTH of freezing) is indistinguishable from
# the ~1.8% structural floor of SKUs the embedder legitimately skips. So assert the exact
# invariant instead: every SKU in the sku_texts.jsonl this run just wrote MUST have a vector in
# the file we are shipping. Any miss means the file is not this run's output.
if [[ -s "$WORKTREE_DIR/viz/data/sku_embeddings.json" && -s "$REPO_ROOT/tools/linker_ml/out/sku_texts.jsonl" ]]; then
  "$NODE_BIN" -e '
    const fs = require("fs");
    const [textsPath, embPath] = process.argv.slice(1);
    const want = fs.readFileSync(textsPath, "utf8").split("\n").filter(Boolean)
      .map((l) => JSON.parse(l).sku);
    const vec = JSON.parse(fs.readFileSync(embPath, "utf8"));
    const missing = want.filter((s) => !vec[s]);
    if (missing.length) {
      console.error(`WARN: sku_embeddings.json is STALE — ${missing.length}/${want.length} encoder inputs have no vector (e.g. ${missing.slice(0, 3).join(", ")}). New SKUs will not be auto-linked until the re-encode succeeds.`);
    } else {
      console.log(`embeddings fresh: all ${want.length} encoder inputs have vectors`);
    }
  ' "$REPO_ROOT/tools/linker_ml/out/sku_texts.jsonl" "$WORKTREE_DIR/viz/data/sku_embeddings.json" || true
fi

# viz/data/index.json is NOT committed either — it is the largest single source of data-branch
# growth (~85 MiB/mo): a ~15 MB file rewritten wholesale every scrape whose history is dead
# weight (the SPA fetches it ONLY at HEAD via state.js). Same fix as embeddings/stats: a fixed
# Release tag, overwritten each scrape. The worktree copy stays for local consumers and is
# excluded from the commit below; pages.yaml stages it into the Pages artifact at deploy so prod
# still serves it SAME-ORIGIN from ./data/index.json (zero frontend change). MUST upload BEFORE
# the push — the Pages deploy fires on the push and downloads from this tag. Best-effort; never
# aborts the scrape (a stale asset serves the last good catalog if this fails).
if command -v gh >/dev/null 2>&1 && [[ -s "$WORKTREE_DIR/viz/data/index.json" ]]; then
  set +e
  bash scripts/upload_release.sh index-latest "$WORKTREE_DIR/viz/data/index.json" \
    || gh release create index-latest "$WORKTREE_DIR/viz/data/index.json" \
         --title "Latest catalog index" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null
  idx_rc=$?
  set -e
  [[ $idx_rc -ne 0 ]] && echo "WARN: index Release upload failed (rc=$idx_rc); next Pages deploy will use the previous asset" >&2
else
  echo "INFO: skipping index Release upload (no gh CLI or no index.json)" >&2
fi

# viz/data/recent.json is NOT committed — HEAD-only (state.js) and wholesale-regenerated every
# run, so its git history is dead weight (~6.5 MiB/mo). Same Release-asset pattern as index;
# pages.yaml stages it into the Pages artifact at deploy. Best-effort.
if command -v gh >/dev/null 2>&1 && [[ -s "$WORKTREE_DIR/viz/data/recent.json" ]]; then
  set +e
  bash scripts/upload_release.sh recent-latest "$WORKTREE_DIR/viz/data/recent.json" \
    || gh release create recent-latest "$WORKTREE_DIR/viz/data/recent.json" \
         --title "Latest recent activity feed" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null
  rec_rc=$?
  set -e
  [[ $rec_rc -ne 0 ]] && echo "WARN: recent Release upload failed (rc=$rec_rc); next Pages deploy will use the previous asset" >&2
else
  echo "INFO: skipping recent Release upload (no gh CLI or no recent.json)" >&2
fi

# viz/data/skus/** is NOT committed either — see the restore-before-build step above: the per-SKU
# price-history cache is INCREMENTAL and the SPA fetches it HEAD-only per item page (~11.8 MiB/mo
# of dead-weight history). Ships as ONE tar.gz on tag skus-latest (14,953 tiny files, measured
# ~1.8 MB compressed), overwritten each scrape; pages.yaml and the email pack workflows download +
# extract it. MUST upload BEFORE the push. Best-effort: a stale asset serves the last good cache.
if command -v gh >/dev/null 2>&1 && [[ -d "$WORKTREE_DIR/viz/data/skus" ]] \
  && compgen -G "$WORKTREE_DIR/viz/data/skus/*.json" >/dev/null; then
  set +e
  # gh release upload names each asset after the FILE's basename (the `#label` suffix only sets a
  # display label, not the asset name) — so the tarball file must literally be `skus.tar.gz`, or
  # every consumer's `--pattern 'skus.tar.gz'` misses it.
  SKUS_TAR_DIR="$(mktemp -d)"
  tar czf "$SKUS_TAR_DIR/skus.tar.gz" -C "$WORKTREE_DIR/viz/data" skus
  bash scripts/upload_release.sh skus-latest "$SKUS_TAR_DIR/skus.tar.gz" \
    || gh release create skus-latest "$SKUS_TAR_DIR/skus.tar.gz" \
         --title "Latest per-SKU price history cache" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null
  sku_rc=$?
  rm -rf "$SKUS_TAR_DIR"
  set -e
  [[ $sku_rc -ne 0 ]] && echo "WARN: skus Release upload failed (rc=$sku_rc); next Pages deploy + email pack will use the previous asset" >&2
else
  echo "INFO: skipping skus Release upload (no gh CLI or no skus cache)" >&2
fi

# --- Auto-link classification (learned classifier) ---
# With fresh embeddings now in the worktree, score unlinked SKUs with the live GBT blend and
# append high-confidence (≥99%-precision bar) cross-store matches to data/sku_links.json.
# They are REAL links everywhere immediately (catalog
# grouping + email alerts, which read only fromSku/toSku); agent audits correct them later.
# Runs AFTER embeddings and BEFORE the email pack (triggered post-commit) so alerts reflect the new groupings. Uses $REPO_ROOT absolute path so featurize's
# default WORKTREE resolves the worktree (same pattern as the re-encode above); it reads + writes
# the worktree's data/sku_links.json (staged below). Best-effort: a failure must NOT abort the
# scrape commit.
#
# --since 25: anchor on SKUs first-seen in the last 25 days. A pair's score is NOT fixed: it can
# cross the bar days after its SKU arrives, as links land and shift the group features (Gretzky
# Ginger Beer Cask at W&B, 2026-10-12), and a 2-day window never re-scored it. The candidate POOL is
# the full catalog either way; per-anchor cost is a handful of blocked comparisons (~75s for all
# ~14k SKUs). Older pairs are left to the whole-catalog agent audit (tools/audit_undecided_pairs.js),
# because a long-window sweep over an untriaged backlog is where the near-bar false positives
# concentrate (16 of 66 wrong on 2026-09-20). Dedup against
# existing links/ignores makes re-runs a no-op, and the tool flushes every 400 anchors so a
# cancelled/timed-out run keeps its progress and resumes cleanly.
#
# Linker v2 (tools/linker_v2/) first judges the listings of the same 25 days that nothing links yet, each against all its
# candidate groups at once. The ranker then only joins listings that already have links. Without the v2 model, or when v2
# fails, the ranker does everything, as before.
ALC_REPORT="$(mktemp -d)/auto_link_report.json"
V2_DIR="${LINKER_V2_DIR:-$REPO_ROOT/tools/linker_v2/model}"
V2_DECISIONS="$(mktemp -d)/linker_v2_decisions.json"
V2_ARGS=()
V2_VECTORS="$(mktemp -d)/linker_vectors.npz"
set +e
if [[ -x "$PYTHON_BIN" && -f "$V2_DIR/meta.json" ]]; then
  LINKER_V2_VECTORS_OUT="$V2_VECTORS" LINKER_V2_DIR="$V2_DIR" PYTHON_BIN="$PYTHON_BIN" NODE_BIN="$NODE_BIN" \
    timeout 2400 bash "$REPO_ROOT/tools/linker_v2/run.sh" "$WORKTREE_DIR" "$(mktemp -d)" "$V2_DECISIONS" 25
  v2_rc=$?
  if [[ $v2_rc -eq 0 && -s "$V2_DECISIONS" ]]; then
    V2_ARGS=(--v2 "$V2_DECISIONS")
  else
    echo "WARN: linker v2 failed (rc=$v2_rc); the previous linker judges every listing this run" >&2
  fi
else
  echo "WARN: linker v2 SKIPPED (no venv at $PYTHON_BIN or no model at $V2_DIR); the previous linker judges every listing this run" >&2
fi
"$NODE_BIN" "$REPO_ROOT/tools/auto_link_classify.mjs" --top 10 --since 25 --relinked 1 --relinked-cap 2000 --report "$ALC_REPORT" "${V2_ARGS[@]}"
alc_rc=$?
set -e
[[ $alc_rc -ne 0 ]] && echo "WARN: auto-link classification failed (rc=$alc_rc); no pending links added this run" >&2

# The title vectors linker v2 just made, so that the fast lane only has to make those of new bottles (scripts/link_new.sh).
if [[ -s "$V2_VECTORS" ]]; then
  bash scripts/upload_release.sh linker-vectors-latest "$V2_VECTORS" \
    || gh release create linker-vectors-latest "$V2_VECTORS" \
         --title "Latest linker v2 title vectors" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null \
    || echo "WARN: linker vectors upload failed; the fast lane links more slowly until the next run" >&2
fi

# What the classifier left undone (near-misses, refused links, conflicting groups), for the next link audit.
# A Release asset, not a commit: it is rewritten every run and only the latest copy matters.
if [[ -s "$ALC_REPORT" ]]; then
  bash scripts/upload_release.sh auto-link-report-latest "$ALC_REPORT" \
    || gh release create auto-link-report-latest "$ALC_REPORT" \
         --title "Latest auto-link report" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null \
    || echo "WARN: auto-link report upload failed; the previous report stays" >&2
fi

# Which outlets carry a sample of the Alberta codes, for the "?" on stores that may not have what they list. Only in the nightly big
# run (23:25 PT), not its retry. Usually under 30 s; the tool stops itself after 90 s.
PT_HOUR="$(TZ=America/Vancouver date +%-H)"
if [[ "$MODE" == "big" && -z "${STORES:-}" ]] && (( PT_HOUR >= 22 || PT_HOUR < 6 )); then
  "$NODE_BIN" tools/pull_liquor_connect.mjs || echo "WARN: the Liquor Connect pull failed" >&2
fi

# Rarity is scored per canonical group, so it must see this run's auto-links. Built before them,
# a new listing linked into a rare group (Longrow 18 back at another store) was scored as its own
# fresh one-store group, and the email pack's byCanon lookup gave it a neutral or missing tier.
# Best-effort like the stats below: on a failure the site and emails keep the previous scores.
#
# Release asset like index.json: rewritten whole every run and only the latest copy is used. MUST upload before the push;
# pages.yaml and send_email_pack.yaml download it.
if "$NODE_BIN" tools/build_viz_rarity.mjs; then
  bash scripts/upload_release.sh rarity-latest "$WORKTREE_DIR/viz/data/rarity.json" \
    || gh release create rarity-latest "$WORKTREE_DIR/viz/data/rarity.json" \
         --title "Latest rarity scores" \
         --notes "Auto-uploaded by run_daily.sh each scrape. Overwritten in place; only 'latest' is kept." 2>/dev/null \
    || echo "WARN: rarity Release upload failed; the site and emails keep the previous scores" >&2
else
  echo "WARN: rarity build failed; the site and emails keep the previous scores" >&2
fi

# #/stats data (docs/stats-rework-plan.md): one file, recomputed from the per-SKU history on big runs, so it must
# follow the skus cache, index.json and this run's auto-links. Release asset like the others: MUST upload before the
# push, never committed. The small monthly copy in data/stats_history/ is committed. Every run rebuilds it (~6 s), so a
# deploy never pairs new page code with an older file.
# Best-effort: on any failure the site keeps serving the previous file.
STATS_ARGS=()
if [[ "$MODE" == "big" ]]; then STATS_ARGS+=(--record); fi
if "$NODE_BIN" tools/build_viz_stats.mjs "${STATS_ARGS[@]}"; then
  bash scripts/upload_release.sh stats-latest "$WORKTREE_DIR/viz/data/stats.json" \
    || gh release create stats-latest "$WORKTREE_DIR/viz/data/stats.json" \
         --title "Latest #/stats data" \
         --notes "Auto-uploaded by run_daily.sh. Overwritten in place; only 'latest' is kept." 2>/dev/null \
    || echo "WARN: stats Release upload failed; #/stats keeps the previous data" >&2
else
  echo "WARN: stats build failed; #/stats keeps the previous data" >&2
fi

# Drop sku_embeddings.json from version control — it now lives as a Release asset (uploaded
# above), not in git. One-time on the first post-migration run; idempotent thereafter
# (--ignore-unmatch is a no-op once it's untracked). The ':(exclude)' pathspec below then keeps
# the (still-on-disk, for local consumers) worktree copy from being re-staged.
git rm --cached --quiet --ignore-unmatch viz/data/sku_embeddings.json 2>/dev/null || true
# The staging command below never adds viz/data, so nothing removed here comes back.
# Same treatment for viz/data/index.json (Release asset on index-latest, see the upload step
# above — the largest single source of data-branch growth at ~85 MiB/mo). Idempotent.
git rm --cached --quiet --ignore-unmatch viz/data/index.json 2>/dev/null || true
# Same treatment for viz/data/recent.json + viz/data/skus/** (Release assets on recent-latest /
# skus-latest, see the upload steps above). Idempotent.
git rm --cached --quiet --ignore-unmatch viz/data/recent.json 2>/dev/null || true
git rm -r --cached --quiet --ignore-unmatch viz/data/skus 2>/dev/null || true
# rarity.json is a Release asset (rarity-latest); db_commits.json is rebuilt from git history every run.
git rm --cached --quiet --ignore-unmatch viz/data/rarity.json viz/data/db_commits.json

# The old #/stats inputs, retired 2026-12-23. Their history stays in git; a no-op once they are gone.
git rm -f --quiet --ignore-unmatch 'reports/common_listings_*.json' viz/data/common_listings_commits.json

# Stage only data and report outputs, never viz/data: its big files are Release assets or rebuilt every run.
git add -A \
  data/db \
  data/db_last_scraped.json \
  reports
git add -A -- data/db_scrape_gaps.json
git add -A -- data/liquor_connect.json 2>/dev/null || true
# Monthly #/stats copies (absent until the first one is written).
git add -A -- data/stats_history 2>/dev/null || true
# Auto-generated SKU links (written by the tracker when pickBetterSku upgrades a record's SKU).
# May not exist on first run; -- pathspec avoids erroring out in that case.
git add -A -- data/sku_links_auto.json 2>/dev/null || true
# Curated SKU links incl. entries appended by auto_link_classify.mjs above. Stage
# ONLY when that step succeeded (alc_rc==0): on a clean cron worktree the classifier is the sole
# writer of this file, so this commits exactly its appends — and gating on success means a crash
# mid-write can never commit a half-written sku_links.json. (No change → git diff is empty → no-op.)
if [[ ${alc_rc:-1} -eq 0 ]]; then
  git add -A -- data/sku_links.json 2>/dev/null || true
fi

if git diff --cached --quiet; then
  echo "No data/report/viz changes to commit." >&2
  exit 0
fi

# Commit message: failed-category summary on the first line, runner metadata +
# the full report in the body.
ts="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"

REPORT_FILE=""
if compgen -G "reports/*.txt" > /dev/null; then
  REPORT_FILE="$(ls -1t reports/*.txt | head -n 1 || true)"
fi

# Failed categories: lift from the tracker's sentinel (empty after the marker
# when nothing failed). Last occurrence wins (one per process).
FAILED_LINE=""
if [[ -f "$TRACKER_LOG" ]]; then
  FAILED_LINE="$(grep -aoE '\[\[FAILED-CATEGORIES\]\].*' "$TRACKER_LOG" | tail -n1 | sed -E 's/^\[\[FAILED-CATEGORIES\]\] ?//')"
fi

# One [[FAILED-REASON]] line per failed category becomes a `failed: Store | Label: reason`
# body line, so the cause is greppable from the data branch history (the first line
# only names the category). grep exits 1 when nothing failed; that must not trip set -e.
FAILED_REASONS=""
if [[ -f "$TRACKER_LOG" ]]; then
  FAILED_REASONS="$(grep -aoE '\[\[FAILED-REASON\]\].*' "$TRACKER_LOG" | sed -E 's/^\[\[FAILED-REASON\]\] ?/failed: /' || true)"
fi

# Mass-removal guard trips: a category whose scan came back so short that the DB
# was preserved instead of mass-removing. Data is intact, but the scraper is
# broken — surface it on the commit first line so `git log` shows it over time.
GUARDED_LINE=""
if [[ -f "$TRACKER_LOG" ]]; then
  GUARDED_LINE="$(grep -aoE '\[\[GUARDED-CATEGORIES\]\].*' "$TRACKER_LOG" | tail -n1 | sed -E 's/^\[\[GUARDED-CATEGORIES\]\] ?//')"
fi

FIRST_LINE="run: ${ts}"
if [[ -n "$FAILED_LINE" ]]; then
  n="$(awk -F'; ' '{print NF}' <<<"$FAILED_LINE")"
  FIRST_LINE="${FIRST_LINE} | FAILED(${n}): ${FAILED_LINE}"
fi
if [[ -n "$GUARDED_LINE" ]]; then
  g="$(awk -F'; ' '{print NF}' <<<"$GUARDED_LINE")"
  FIRST_LINE="${FIRST_LINE} | GUARDED(${g}): ${GUARDED_LINE}"
fi
if [[ -n "$STUCK_LINE" ]]; then
  s="$(awk -F'; ' '{print NF}' <<<"$STUCK_LINE")"
  FIRST_LINE="${FIRST_LINE} | STUCK(${s}): ${STUCK_LINE}"
fi

# Runner egress IP + identity, so store blocks can be correlated to the IP over
# time. Best-effort: never let it abort the commit.
RUNNER_IP="$(curl -fsS --max-time 8 https://api.ipify.org 2>/dev/null || echo unknown)"

MSG_FILE="$(mktemp)"
{
  echo "$FIRST_LINE"
  echo
  echo "runner: ip=${RUNNER_IP} run_id=${GITHUB_RUN_ID:-local} os=${RUNNER_OS:-?} name=${RUNNER_NAME:-?}"
  echo
  # VPN diagnostics: multi-line content from the tunnel step's temp file.
  # Each line is a self-contained status like "vpn: ok (egress X, store ...)".
  if [[ -n "${VPN_DIAG_FILE:-}" && -f "$VPN_DIAG_FILE" ]]; then
    cat "$VPN_DIAG_FILE"
  elif [[ -n "${VPN_OK:-}" ]]; then
    # Fallback for older env-var style (local runs, etc.)
    if [[ "$VPN_OK" == "true" ]]; then
      echo "vpn: ok (egress ${VPN_EGRESS_IP:-unknown})"
    else
      echo "vpn: off"
    fi
  fi
  echo
  if [[ -n "$FAILED_REASONS" ]]; then
    printf '%s\n\n' "$FAILED_REASONS"
  fi
  if [[ -n "$REPORT_FILE" && -f "$REPORT_FILE" ]]; then
    cat "$REPORT_FILE"
  else
    echo "(no report file found in reports/*.txt)"
  fi
} > "$MSG_FILE"

git commit -F "$MSG_FILE" -q
rm -f "$MSG_FILE" "$TRACKER_LOG"

# Merges with whatever other runs pushed meanwhile, listing by listing, and writes data_sha to GITHUB_OUTPUT.
"$NODE_BIN" "$REPO_ROOT/tools/push_data_commit.js"
