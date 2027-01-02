#!/usr/bin/env bash
# ship_data.sh <data commit> [fast]: deploy the site, then send that commit's alert emails. The email job waits for the deploy by itself.
# fast: first give the listings to the API, where the site finds them at once; the alerts then do not have to wait.
# GitHub sometimes refuses a dispatch, and one refusal used to lose that run's alerts.
set -euo pipefail
dispatch() {
	for n in 1 2 3 4 5; do
		if gh workflow run "$@"; then return 0; fi
		echo "::warning::could not start $1 (attempt $n)"
		sleep $((n * 5))
	done
	echo "::error::gave up starting $1: run it by hand with the arguments: $*"
	return 1
}
rc=0
live=false
if [[ "${2:-}" == fast ]] && ! git -C .worktrees/data diff --quiet "$1^1" "$1" -- data/sku_links.json; then
	echo "this commit links a bottle, and the site only learns links from its deploy: the alerts wait for it"
elif [[ "${2:-}" == fast ]]; then
	if (cd .worktrees/data && node ../../tools/tell_site.mjs "$1"); then live=true; else echo "::warning::the site does not have these listings yet, so the alerts wait for the deploy"; fi
fi
dispatch pages.yaml --ref main || rc=1
dispatch send_email_pack.yaml --ref main -f data_sha="$1" -f site_has_it="$live" || rc=1
exit $rc
