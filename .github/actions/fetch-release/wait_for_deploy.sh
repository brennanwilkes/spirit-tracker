#!/usr/bin/env bash
# Wait until the site has this run's data commit. scripts/ship_data.sh starts the site deploy just before the email job, so
# the newest deploy that is older than this run has the commit, and so has every later one. Waiting for all running deploys instead made an
# alert wait for the deploy of the next scan too. A broken or stuck deploy must not hold alerts back for long.
set -euo pipefail
started="$(gh run view "$GITHUB_RUN_ID" --repo "$GITHUB_REPOSITORY" --json createdAt --jq .createdAt)"
for _ in $(seq 1 150); do
	state="$(gh run list --repo "$GITHUB_REPOSITORY" -w pages.yaml -L 30 --json createdAt,status,conclusion --jq "
		(map(select(.createdAt <= \"$started\").createdAt) | max) as \$own
		| map(select(\$own != null and .createdAt >= \$own))
		| if any(.conclusion == \"success\") then \"live\" elif all(.status == \"completed\") then \"failed\" else \"busy\" end")" || state="busy"
	case "$state" in
		live) echo "the site has this commit"; exit 0 ;;
		failed) echo "::warning::the site deploy failed; sending the alerts anyway"; exit 0 ;;
	esac
	sleep 2
done
echo "::warning::the site deploy is still running after 5 minutes; sending the alerts anyway"
