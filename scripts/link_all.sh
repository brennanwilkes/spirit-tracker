#!/usr/bin/env bash
# link_all.sh <out.json>: for the fast lane's dry run. What linker v2 decides on the last commit's data when it judges every recent listing, as a full
# run does, and not only the new ones (link_new.sh). Writes the resulting sku_links.json to <out.json>. Run from the data worktree; changes nothing in it.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$(realpath -m "$1")"
WORK="$(mktemp -d)"
git worktree add -q --detach "$WORK/wt" HEAD
git show HEAD^1:data/sku_links.json > "$WORK/wt/data/sku_links.json"
mkdir -p "$WORK/wt/viz/data" "$WORK/v2"
node "$ROOT/tools/build_viz_index.js" --root "$WORK/wt" --from "$LAST_INDEX"
bash "$ROOT/tools/linker_v2/run.sh" "$WORK/wt" "$WORK/v2" "$WORK/decisions.json" 25
DATA_WORKTREE="$WORK/wt" node "$ROOT/tools/auto_link_classify.mjs" --v2 "$WORK/decisions.json" --v2-only
cp "$WORK/wt/data/sku_links.json" "$OUT"
git worktree remove --force "$WORK/wt"
rm -rf "$WORK"
