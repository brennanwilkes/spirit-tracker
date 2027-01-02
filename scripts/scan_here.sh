#!/usr/bin/env bash
# scan_here.sh <file with store keys>: fast lane scans in this job, for shops that need the VPN it is connected to already. A new job would spend
# about a minute connecting again. A scan that fails gets a job of its own after all. Needs the linker (.github/actions/linker).
set -euo pipefail
[[ -s "$1" ]] || { echo "nothing to scan here"; exit 0; }
DATA=.worktrees/data
if [[ ! -d "$DATA" ]]; then
	git config --global user.name "github-actions[bot]"
	git config --global user.email "41898282+github-actions[bot]@users.noreply.github.com"
	mkdir -p .worktrees
	git clone -q --depth 1 --branch data "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" "$DATA"
fi
rc=0
while read -r store; do
	result="$(mktemp)"
	echo "== scanning $store"
	if STORE="$store" GITHUB_OUTPUT="$result" timeout 600 bash scripts/fast_lane.sh scan < /dev/null && ! grep -qE '^(failed=.|needs_linker)' "$result"; then
		sha="$(sed -n 's/^data_sha=//p' "$result" | tail -n1)"
		[[ -z "$sha" ]] || bash scripts/ship_data.sh "$sha" fast || rc=1
	else
		echo "::warning::scan of $store failed here, starting a job for it"
		sha="$(sed -n 's/^data_sha=//p' "$result" | tail -n1)"
		[[ -z "$sha" ]] || bash scripts/ship_data.sh "$sha" fast || rc=1
		git -C "$DATA" reset -q --hard
		gh workflow run fast_lane.yaml --ref main -f store="$store" -f vpn=true || rc=1
	fi
done < "$1"
exit $rc
