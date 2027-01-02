#!/usr/bin/env bash
# link_new.sh <new.json>: run linker v2 on the new listings in the data worktree, before they are committed. Run from the data worktree, new.json from
# tools/new_listings.js. Writes the links to data/sku_links.json. Needs the linker (.github/actions/linker). Any failure exits non-zero, and then nothing
# may be committed or emailed (owner, 2027-01-02).
#
# Same model, same bar and same code as scripts/run_daily.sh, on an index built from the last full run's index.json plus the worktree. It leaves out
# what does not decide about a new listing: the older linker, which only joins bottles that already have links.
set -euo pipefail
NEW="$(realpath "$1")"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WT="$PWD"
WORK="$(mktemp -d)"
fetch() { bash "$ROOT/.github/actions/fetch-release/fetch_release.sh" "$1" --repo brennanwilkes/spirit-tracker --pattern "$2" --output "$3"; }
at() { echo "[link-new] $1: ${SECONDS}s"; }

# LAST_INDEX / LINKER_V2_VECTORS_IN: files that are here already (tests)
[[ -n "${LAST_INDEX:-}" ]] || { LAST_INDEX="$WORK/last_index.json"; fetch index-latest index.json "$LAST_INDEX"; }
if [[ -z "${LINKER_V2_VECTORS_IN:-}" ]]; then
	# Without this file the linker reads every title again, which is slower and gives the same answer.
	if gh release download linker-vectors-latest --repo brennanwilkes/spirit-tracker --pattern linker_vectors.npz --output "$WORK/linker_vectors.npz"; then export LINKER_V2_VECTORS_IN="$WORK/linker_vectors.npz"; fi
fi
at downloads
mkdir -p viz/data
node "$ROOT/tools/build_viz_index.js" --root "$WT" --from "$LAST_INDEX" --first-seen-now "$NEW" --new "$WORK/since.json"
# Also the listings that earlier fast lane runs saved since the last full run.
node -e '
	const fs = require("fs");
	const [a, b, out] = process.argv.slice(1);
	fs.writeFileSync(out, JSON.stringify([...new Set([...JSON.parse(fs.readFileSync(a)).judge, ...JSON.parse(fs.readFileSync(b))])]));' "$NEW" "$WORK/since.json" "$WORK/only.json"
mkdir "$WORK/v2"
LINKER_V2_ONLY="$WORK/only.json" bash "$ROOT/tools/linker_v2/run.sh" "$WT" "$WORK/v2" "$WORK/decisions.json" 25
at judged
DATA_WORKTREE="$WT" node "$ROOT/tools/auto_link_classify.mjs" --v2 "$WORK/decisions.json" --v2-only
# A listing without a proper name ("750") is never judged, here or in a full run.
node -e '
	const fs = require("fs");
	const [a, b] = process.argv.slice(1).map((f) => JSON.parse(fs.readFileSync(f)));
	const judged = new Set(b.anchors);
	const not = a.judge.filter((s) => !judged.has(s));
	console.log(`[link-new] ${a.judge.length - not.length} of ${a.judge.length} new listings judged${not.length ? `, no usable name or hidden: ${not.join(" ")}` : ""}`);' "$NEW" "$WORK/decisions.json"
rm -rf "$WORK"
at done
