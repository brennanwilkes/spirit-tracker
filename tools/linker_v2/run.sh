#!/usr/bin/env bash
# Linker v2 for one scrape: judge every new, still unlinked listing and write the decisions file that auto_link_classify.mjs --v2 turns into links.
#
#   run.sh <data worktree> <empty work folder> <out.json> [days, default 25]
#
# Only reads the worktree (index.json, links, ignores, hidden, gbt_model.json). LINKER_V2_DIR = model folder, LINKER_MODEL_DIR = the encoder.
# LINKER_V2_ONLY = JSON list of skus: judge only these (the fast lane, scripts/link_new.sh). LINKER_V2_VECTORS_IN / _OUT = see encode.py.
# Any failure exits non-zero and leaves no decisions file; the caller then runs the previous linker for everything.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKTREE="$(cd "$1" && pwd)"
WORK="$(cd "$2" && pwd)"
OUT="$3"
SINCE="${4:-25}"
MODEL="${LINKER_V2_DIR:-$HERE/model}"
ENCODER="${LINKER_MODEL_DIR:-$HERE/../linker_ml/out/model_ft}"
PY="${PYTHON_BIN:-$HERE/../linker_ml/.venv/bin/python}"
NODE="${NODE_BIN:-node}"
THREADS="${LINKER_V2_THREADS:-$(nproc)}"
SHARDS=$((THREADS < 3 ? THREADS : 3))
ONLY=()
if [[ -n "${LINKER_V2_ONLY:-}" ]]; then
	ONLY=(--only "$(realpath "$LINKER_V2_ONLY")")
	SHARDS=1
fi

[[ -z "$(ls -A "$WORK")" ]] || { echo "[linker-v2] work folder $WORK is not empty" >&2; exit 1; }
[[ ! -e "$OUT" ]] || { echo "[linker-v2] $OUT already exists" >&2; exit 1; }

# The linker reads cleaned titles; everything else comes from the worktree as it is.
STAGE="$WORK/stage"
mkdir -p "$STAGE/viz/data"
ln -s "$WORKTREE/data" "$STAGE/data"
ln -s "$WORKTREE/viz/data/gbt_model.json" "$STAGE/viz/data/gbt_model.json"
"$PY" "$HERE/clean_titles.py" "$WORKTREE/viz/data/index.json" "$STAGE/viz/data/index.json"

export DATA_WORKTREE="$STAGE" OMP_NUM_THREADS="$THREADS"
"$NODE" "$HERE/pairs.mjs" texts "$WORK" --since "$SINCE" "${ONLY[@]}"
"$PY" "$HERE/encode.py" "$WORK" "$ENCODER" full
pids=()
for ((s = 0; s < SHARDS; s++)); do
	"$NODE" "$HERE/pairs.mjs" pairs "$WORK" "$s" "$SHARDS" &
	pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
"$PY" "$HERE/score.py" "$WORK" "$STAGE/viz/data/index.json" "$MODEL" "$OUT" "$THREADS"
