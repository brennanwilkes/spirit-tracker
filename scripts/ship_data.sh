#!/usr/bin/env bash
# ship_data.sh <data commit>: deploy the site, then send that commit's alert emails. The email job waits for the deploy by itself.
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
dispatch pages.yaml --ref main || rc=1
dispatch send_email_pack.yaml --ref main -f data_sha="$1" || rc=1
exit $rc
