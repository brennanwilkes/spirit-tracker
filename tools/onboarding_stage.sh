#!/usr/bin/env bash
# Stage a wave's pre-onboarding link audit (STORE_ONBOARDING_PLAN.md §5 L0).
#
#   tools/onboarding_stage.sh [--stage DIR] <staged db dir | staged db file>...
#
# Builds <stage> (default audit/onboarding/stage) = a copy of the data worktree + the Release assets +
# the wave's staged DB files, with index.json, the per-SKU cache, rarity and the embeddings rebuilt for
# the staged catalog using the SHIPPED encoder checkpoint. Every audit tool then runs with the stage as
# its data root (the final block prints each tool's flag). Nothing is ever written into .worktrees/data
# or tools/linker_ml/out. The stage has no .git (it sits inside the main checkout's ignored audit/, so a git
# command run there resolves to the MAIN repo, never to the data worktree).
#
# Git history: old SKUs must keep their real first-seen and only the wave's SKUs get the stage time. By default
# index first-seen is seeded from the Release index (the builder runs with an empty commit manifest, ~10 s);
# FULL_HISTORY_INDEX=1 instead runs the production git-history walk (~15 min) through GIT_DIR pointing at the
# real worktree's gitdir (read-only commands). build_viz_sku_cache.js gets the same GIT_DIR for its collision
# reconcile. Never export GIT_DIR in your shell: with it set, a `git add` run from the stage would write
# into the real worktree's index.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_WT="${DATA_WORKTREE_DIR:-$REPO_ROOT/.worktrees/data}"
STAGE="$REPO_ROOT/audit/onboarding/stage"
PYTHON_BIN="${PYTHON_BIN:-$REPO_ROOT/tools/linker_ml/.venv/bin/python}"
MAX_ASSET_AGE_H="${MAX_ASSET_AGE_H:-48}"

die() { echo "ERROR: $*" >&2; exit 1; }
log() { echo "    $*"; }

STEP_NAMES=()
STEP_SECS=()
STEP_T0=$SECONDS
STEP_NAME=""
step() {
  if [[ -n "$STEP_NAME" ]]; then
    STEP_NAMES+=("$STEP_NAME"); STEP_SECS+=($((SECONDS - STEP_T0)))
    log "(step took $((SECONDS - STEP_T0))s)"
  fi
  STEP_NAME="$1"
  STEP_T0=$SECONDS
  echo
  echo "==> $1"
}

WAVE_ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --stage) [[ $# -ge 2 ]] || die "--stage needs a directory"; STAGE="$2"; shift 2 ;;
    -h|--help) sed -n '2,18p' "${BASH_SOURCE[0]}"; exit 0 ;;
    -*) die "unknown flag $1" ;;
    *) WAVE_ARGS+=("$1"); shift ;;
  esac
done
[[ ${#WAVE_ARGS[@]} -gt 0 ]] || die "pass at least one staged db file or directory of data/db/*.json"

STAGE_START_ISO="$(date -u +%Y-%m-%dT%H:%M:%S.000Z)"
STAGE_DAY="$(date -u +%F)"

step "preflight"
for c in rsync gh node tar realpath; do command -v "$c" >/dev/null || die "$c not found"; done
[[ -x "$PYTHON_BIN" ]] || die "no python venv at $PYTHON_BIN"
gh auth status >/dev/null 2>&1 || die "gh is not authenticated; the owner must re-auth (this script never changes auth)"
[[ -f "$SOURCE_WT/.git" ]] || die "$SOURCE_WT is not a git worktree"

SRC_REAL="$(realpath "$SOURCE_WT")"
STAGE="$(realpath -m "$STAGE")"
case "$STAGE/" in "$SRC_REAL"/*) die "refusing to write inside the data worktree ($SRC_REAL)" ;; esac
case "$SRC_REAL/" in "$STAGE"/*) die "stage $STAGE contains the data worktree" ;; esac
[[ "$STAGE" != "$REPO_ROOT" && "$STAGE" != "/" ]] || die "bad stage dir $STAGE"
if [[ -e "$STAGE" && -n "$(ls -A "$STAGE")" && ! -f "$STAGE/.onboarding_stage" ]]; then
  die "$STAGE exists, is not empty and is not an onboarding stage (no .onboarding_stage marker)"
fi

GITDIR="$(sed -n 's/^gitdir: //p' "$SOURCE_WT/.git")"
[[ -d "$GITDIR" ]] || die "cannot resolve the worktree gitdir from $SOURCE_WT/.git"
real_git() { git --no-optional-locks -C "$SOURCE_WT" "$@"; }
[[ "$(real_git rev-parse --abbrev-ref HEAD)" == "data" ]] || die "$SOURCE_WT is not on the data branch"
SRC_SHA="$(real_git rev-parse HEAD)"
log "source: $SRC_REAL @ ${SRC_SHA:0:10} ($(real_git log -1 --format=%cI))"
real_git status --porcelain | grep -v '^??' | sed 's/^/    modified (copied as-is): /' || true

mkdir -p "$STAGE/work"
printf 'created=%s\nsource_sha=%s\n' "$STAGE_START_ISO" "$SRC_SHA" > "$STAGE/.onboarding_stage"
UNTRACKED_LIST="$STAGE/work/untracked_db_excluded.txt"
real_git ls-files --others --exclude-standard -- data/db | sed 's#^#/#' > "$UNTRACKED_LIST"
if [[ -s "$UNTRACKED_LIST" ]]; then
  log "untracked data/db files in the real worktree, NOT staged ($(wc -l < "$UNTRACKED_LIST")):"
  sed 's/^/      /' "$UNTRACKED_LIST"
fi

step "rsync data worktree -> stage (no .git, no Release-asset files)"
rsync -a --delete --stats \
  --filter='P /work/' --filter='P /.onboarding_stage' \
  --exclude=/.git --exclude=/audit/ \
  --exclude=/viz/data/skus/ --exclude=/viz/data/index.json --exclude=/viz/data/sku_embeddings.json --exclude=/viz/data/recent.json \
  --exclude-from="$UNTRACKED_LIST" \
  "$SRC_REAL/" "$STAGE/" | grep -E '^(Number of files|Total file size)' | sed 's/^/    /'
[[ ! -e "$STAGE/.git" ]] || die "stage has a .git"
for f in data/sku_links.json data/sku_collisions.json viz/data/gbt_model.json; do
  [[ -s "$STAGE/$f" ]] || die "stage is missing $f"
done
[[ "$(head -c1 "$STAGE/viz/data/gbt_model.json")" == "{" ]] || die "gbt_model.json is not JSON (LFS pointer?)"

step "Release assets -> stage"
DL="$STAGE/work/dl"
rm -rf "$DL"
mkdir -p "$DL"
download_asset() {
  local tag="$1" name="$2" age_check="$3"
  local updated age_h
  updated="$(gh release view "$tag" --json assets --jq ".assets[] | select(.name==\"$name\") | .updatedAt")"
  [[ -n "$updated" ]] || die "release $tag has no asset $name"
  age_h=$(( ($(date +%s) - $(date -d "$updated" +%s)) / 3600 ))
  log "$tag/$name updatedAt=$updated (${age_h}h old)"
  if [[ "$age_check" == "age" && $age_h -gt $MAX_ASSET_AGE_H ]]; then
    die "$tag/$name is older than ${MAX_ASSET_AGE_H}h (CI stalled?); set MAX_ASSET_AGE_H to override"
  fi
  gh release download "$tag" --pattern "$name" --dir "$DL" --clobber
}
download_asset index-latest index.json age
download_asset skus-latest skus.tar.gz age
download_asset embeddings-latest sku_embeddings.json age
rm -rf "$STAGE/viz/data/skus"
tar xzf "$DL/skus.tar.gz" -C "$STAGE/viz/data"
[[ -s "$STAGE/viz/data/skus/_collisions.stamp" ]] || die "skus tarball has no _collisions.stamp"
log "skus cache: $(find "$STAGE/viz/data/skus" -name '*.json' | wc -l) files"
cp "$DL/sku_embeddings.json" "$STAGE/viz/data/sku_embeddings.json"
cp "$DL/index.json" "$STAGE/viz/data/index.json"

step "stage the wave's DB files"
read -r -d '' STAMP_JS <<'JS' || true
const fs = require("fs");
const [src, dest, nowIso, isNew] = process.argv.slice(1);
const raw = fs.readFileSync(src, "utf8");
const o = JSON.parse(raw);
if (!Array.isArray(o.items) || typeof o.store !== "string" || typeof o.category !== "string") {
  console.error(`${src}: not a data/db file (needs store, category, items[])`);
  process.exit(1);
}
const was = o.updatedAt;
o.updatedAt = nowIso;
if (isNew === "1") o.createdAt = nowIso;
fs.writeFileSync(dest, JSON.stringify(o, null, raw.startsWith("{\n") ? 2 : 0) + (raw.endsWith("\n") ? "\n" : ""));
const live = o.items.filter((i) => !i.removed).length;
console.log(`    ${require("path").basename(dest)}: ${o.items.length} items (${live} live), ${isNew === "1" ? "NEW file" : "REPLACES a real file"}, updatedAt ${was} -> ${nowIso}`);
JS
WAVE_FILES=()
for a in "${WAVE_ARGS[@]}"; do
  if [[ -f "$a" ]]; then
    WAVE_FILES+=("$(realpath "$a")")
  elif [[ -d "$a" ]]; then
    d="$a"
    [[ -d "$a/data/db" ]] && d="$a/data/db"
    found=0
    for f in "$d"/*.json; do [[ -f "$f" ]] && { WAVE_FILES+=("$(realpath "$f")"); found=1; }; done
    [[ $found -eq 1 ]] || die "no *.json in $d"
  else
    die "$a is not a file or directory"
  fi
done
WAVE_STAGED=()
for f in "${WAVE_FILES[@]}"; do
  base="$(basename "$f")"
  [[ "$f" != "$STAGE"/* ]] || die "wave file $f is inside the stage"
  is_new=1
  [[ -f "$SRC_REAL/data/db/$base" ]] && is_new=0
  node -e "$STAMP_JS" "$f" "$STAGE/data/db/$base" "$STAGE_START_ISO" "$is_new"
  WAVE_STAGED+=("$STAGE/data/db/$base")
done
printf 'wave_file=%s\n' "${WAVE_FILES[@]}" >> "$STAGE/.onboarding_stage"

read -r -d '' SEED_JS <<'JS' || true
const fs = require("fs");
const [relPath, stgPath] = process.argv.slice(1);
const rel = JSON.parse(fs.readFileSync(relPath, "utf8")).items;
const stgObj = JSON.parse(fs.readFileSync(stgPath, "utf8"));
const key = (r, sku) => `${r.store}|${r.category}|${sku}|${r.url}`;
const relMap = new Map(rel.map((r) => [key(r, r.sku), r]));
let seeded = 0, fresh = 0;
for (const r of stgObj.items) {
  const o = relMap.get(key(r, r.sku)) || (r.rawSku !== undefined ? relMap.get(key(r, r.rawSku)) : undefined);
  if (!o) { if (!r.removed) fresh++; continue; }
  r.firstSeenAt = o.firstSeenAt;
  if (r.removed) r.updatedAt = o.updatedAt;
  seeded++;
}
fs.writeFileSync(stgPath, JSON.stringify(stgObj) + "\n");
console.log(`    seeded first-seen on ${seeded} rows from the Release index; ${fresh} live rows keep the stage time`);
JS
step "rebuild index.json, per-SKU cache, rarity (stage copy of the builders + main's tools/lib and src/utils)"
for p in tools/lib/ src/utils/; do
  rsync -ac --itemize-changes "$REPO_ROOT/$p" "$STAGE/$p" | grep '^>f' | sed "s#^#    overlay from main: $p #" || true
done
for p in tools/build_viz_index.js tools/build_viz_sku_cache.js tools/build_viz_stats.mjs tools/build_viz_rarity.mjs; do
  rsync -ac --itemize-changes "$REPO_ROOT/$p" "$STAGE/$p" | grep '^>f' | sed "s#^#    overlay from main: #" || true
done
GIT_DIR="$GITDIR" GIT_OPTIONAL_LOCKS=0 bash -c "cd '$STAGE' && node tools/build_viz_commits.js"
if [[ "${FULL_HISTORY_INDEX:-0}" == "1" ]]; then
  log "index: full git-history first-seen walk, as production (~15 min)"
  GIT_DIR="$GITDIR" GIT_OPTIONAL_LOCKS=0 bash -c "cd '$STAGE' && node tools/build_viz_index.js"
else
  log "index: first-seen seeded from the Release index (FULL_HISTORY_INDEX=1 walks git history instead, ~15 min)"
  cp -f "$STAGE/viz/data/db_commits.json" "$STAGE/work/db_commits.real.json"
  printf '{"files":{}}\n' > "$STAGE/viz/data/db_commits.json"
  (cd "$STAGE" && node tools/build_viz_index.js)
  cp -f "$STAGE/work/db_commits.real.json" "$STAGE/viz/data/db_commits.json"
  node -e "$SEED_JS" "$DL/index.json" "$STAGE/viz/data/index.json"
fi
GIT_DIR="$GITDIR" GIT_OPTIONAL_LOCKS=0 bash -c "cd '$STAGE' && node tools/build_viz_sku_cache.js"
(cd "$STAGE" && node tools/build_viz_rarity.mjs)

step "cross-check the rebuilt index against the Release index"
read -r -d '' CROSS_JS <<'JS' || true
const fs = require("fs");
const [relPath, stgPath, startIso, newOut] = process.argv.slice(1);
const rel = JSON.parse(fs.readFileSync(relPath, "utf8")).items;
const stg = JSON.parse(fs.readFileSync(stgPath, "utf8")).items;
const key = (r) => `${r.store}|${r.category}|${r.sku}|${r.url}`;
const relMap = new Map(rel.map((r) => [key(r), r]));
const stgMap = new Map(stg.map((r) => [key(r), r]));
let common = 0, fsDiff = 0, stateDiff = 0;
const newRows = [];
for (const [k, r] of stgMap) {
  const o = relMap.get(k);
  if (!o) { if (r.firstSeenAt >= startIso) newRows.push(r); continue; }
  common++;
  if (o.firstSeenAt !== r.firstSeenAt) fsDiff++;
  if (o.removed !== r.removed || o.price !== r.price) stateDiff++;
}
let onlyRel = 0;
for (const k of relMap.keys()) if (!stgMap.has(k)) onlyRel++;
const onlyStg = stgMap.size - common;
console.log(`    release rows ${rel.length}, stage rows ${stg.length}, common ${common}`);
console.log(`    firstSeenAt differs on ${fsDiff} common rows (${(100 * fsDiff / common).toFixed(2)}%)`);
console.log(`    price/removed differs on ${stateDiff} common rows (local worktree vs CI state)`);
console.log(`    rows only in Release: ${onlyRel} (worktree behind CI, or rows CI dropped); only in stage: ${onlyStg}, of which first-seen at stage time: ${newRows.length} (${newRows.filter((r) => !r.removed).length} live)`);
if (onlyRel > 0) console.log("    WARN: the local data worktree is behind CI or diverged; `git pull` it (owner action) before trusting the stage as 'today'");
if (fsDiff / common > 0.005) { console.error("ERROR: first-seen history was not read correctly (>0.5% of rows differ)"); process.exit(1); }
if (newRows.length === 0) { console.error("ERROR: no row got a stage-time first-seen; the wave files added nothing new"); process.exit(1); }
const skus = [...new Set(newRows.map((r) => r.sku))].sort();
fs.writeFileSync(newOut, skus.join("\n") + "\n");
console.log(`    ${skus.length} distinct new SKUs -> ${newOut}`);
JS
node -e "$CROSS_JS" "$DL/index.json" "$STAGE/viz/data/index.json" "$STAGE_START_ISO" "$STAGE/work/new_skus.txt"

step "checkpoint: Release model-ft-<MODEL_VERSION> vs local out/model_ft"
MODEL_VERSION="$(tr -d '[:space:]' < "$REPO_ROOT/tools/linker_ml/MODEL_VERSION")"
log "MODEL_VERSION=$MODEL_VERSION"
download_asset "model-ft-$MODEL_VERSION" model_ft.tar.gz noage
MODEL_DIR="$STAGE/work/model_ft"
rm -rf "$MODEL_DIR"
mkdir -p "$MODEL_DIR"
tar xzf "$DL/model_ft.tar.gz" -C "$MODEL_DIR"
[[ -s "$MODEL_DIR/model.safetensors" ]] || die "Release checkpoint has no model.safetensors"
LOCAL_MODEL="$REPO_ROOT/tools/linker_ml/out/model_ft"
if [[ -d "$LOCAL_MODEL" ]]; then
  if diff -rq "$LOCAL_MODEL" "$MODEL_DIR" >/dev/null; then
    log "local out/model_ft is IDENTICAL to the Release checkpoint (model.safetensors sha256 $(sha256sum "$MODEL_DIR/model.safetensors" | cut -c1-16)...)"
  else
    log "WARN: local out/model_ft DIFFERS from the Release checkpoint; using the Release copy ($MODEL_DIR)"
    diff -rq "$LOCAL_MODEL" "$MODEL_DIR" | sed 's/^/      /' || true
  fi
else
  log "no local out/model_ft; using the Release copy ($MODEL_DIR)"
fi

step "re-encode the staged catalog (LINKER_OUT_DIR=$STAGE/work/linker_out)"
OUT_DIR="$STAGE/work/linker_out"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"
DATA_WORKTREE="$STAGE" LINKER_OUT_DIR="$OUT_DIR" node "$REPO_ROOT/tools/linker_ml/build_dataset.mjs"
DATA_WORKTREE="$STAGE" LINKER_OUT_DIR="$OUT_DIR" LINKER_MODEL_DIR="$MODEL_DIR" "$PYTHON_BIN" "$REPO_ROOT/tools/linker_ml/encode.py"
cp -f "$OUT_DIR/embeddings.json" "$STAGE/viz/data/sku_embeddings.json"

step "assert embedding freshness + checkpoint equivalence"
read -r -d '' EMB_JS <<'JS' || true
const fs = require("fs");
const [textsPath, embPath, relEmbPath, newSkusPath] = process.argv.slice(1);
const want = fs.readFileSync(textsPath, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).sku);
const vec = JSON.parse(fs.readFileSync(embPath, "utf8"));
const missing = want.filter((s) => !vec[s]);
if (missing.length) {
  console.error(`ERROR: ${missing.length}/${want.length} encoder inputs have no vector (e.g. ${missing.slice(0, 3).join(", ")})`);
  process.exit(1);
}
console.log(`    embeddings fresh: all ${want.length} encoder inputs have vectors`);
const newSkus = fs.readFileSync(newSkusPath, "utf8").split("\n").filter(Boolean);
const wantSet = new Set(want);
const noText = newSkus.filter((s) => !wantSet.has(s));
console.log(`    new SKUs: ${newSkus.length - noText.length} encoded, ${noText.length} with no encoder text (removed-only or skipped by the encoder)`);
const rel = JSON.parse(fs.readFileSync(relEmbPath, "utf8"));
let n = 0, differing = 0, maxDiff = 0;
// A wave row can change an existing SKU's aggregate name (and so its text and vector) and local links
// can differ from CI's; both move vectors legitimately. The checkpoint test uses the SKUs they cannot touch.
const waveSkus = new Set();
for (const f of process.argv.slice(5)) for (const i of JSON.parse(fs.readFileSync(f, "utf8")).items) waveSkus.add(String(i.sku));
let waveSkipped = 0;
for (const s of Object.keys(vec)) {
  const a = vec[s], b = rel[s];
  if (!b) continue;
  if (waveSkus.has(s)) { waveSkipped++; continue; }
  n++;
  let d = 0;
  for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  if (d > 2e-4) differing++;
  if (d > maxDiff) maxDiff = d;
}
console.log(`    vs Release sku_embeddings.json: ${n} shared SKUs not carried by wave rows, ${differing} differ by >2e-4, max abs diff ${maxDiff.toFixed(5)} (${waveSkipped} wave-carried SKUs skipped)`);
if (n === 0 || differing / n > 0.01) {
  console.error("ERROR: the staged encoder does not reproduce the shipped vectors (wrong checkpoint, or the Release file is stale)");
  process.exit(1);
}
JS
node -e "$EMB_JS" "$OUT_DIR/sku_texts.jsonl" "$STAGE/viz/data/sku_embeddings.json" "$DL/sku_embeddings.json" "$STAGE/work/new_skus.txt" "${WAVE_STAGED[@]}"

step "done"
STEP_NAMES+=("$STEP_NAME"); STEP_SECS+=($((SECONDS - STEP_T0)))
echo
echo "Step timings:"
for i in "${!STEP_NAMES[@]}"; do printf '    %4ss  %s\n' "${STEP_SECS[$i]}" "${STEP_NAMES[$i]}"; done

cat <<EOF

Stage ready: $STAGE   (stage day $STAGE_DAY, started $STAGE_START_ISO)
New wave SKUs: $STAGE/work/new_skus.txt     Put audit outputs under $STAGE/work/ (a re-stage keeps it, deletes the rest).

Tool flags differ, so a bare run silently reads .worktrees/data:
  export DATA_WORKTREE=$STAGE LINKER_OUT_DIR=$STAGE/work/linker_out    # featurize-based tools (env)
  DATA_WORKTREE=$STAGE node tools/auto_link_classify.mjs --dry-run --since 1 --top 10   # --since is DAYS; dry-run prints pairs to stdout only
  DATA_WORKTREE=$STAGE node tools/audit_classical_pairs.mjs --min 0.5 --out <file.jsonl>
  DATA_WORKTREE=$STAGE node tools/audit_page_oracle.mjs --out <file.jsonl> [--modes ...]
  node scripts/audit_new_listings.js --root $STAGE --since $STAGE_DAY --out <file>   # --since is a date
  node tools/audit_coverage_check.js --root $STAGE ...
  node tools/audit_undecided_pairs.js --root $STAGE ...
  node tools/detect_sku_collisions.mjs --root $STAGE ...
  node tools/validate_proposal_skus.js --root $STAGE --proposal <file>
  node tools/apply_audit_proposal.js --root $SRC_REAL --proposal <file>   # L4 only: the REAL worktree, dry-run first
Never export GIT_DIR / GIT_WORK_TREE. Not staged (need real git history, run against the real worktree if ever
needed): build_viz_commits, build_viz_recent, build_email_event_pack, diff_report,
build_viz_sku_cache --full-reindex.
The data worktree is copied as it is on disk (uncommitted links/collisions/hidden edits included, untracked
data/db files excluded). If it is behind CI (the cross-check WARN), the owner should \`git pull\` it and re-stage.
EOF
