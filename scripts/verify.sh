#!/usr/bin/env bash
# Wait until the site is healthy AND runs the expected commit.
# Usage: verify.sh https://site.azurewebsites.net <commit>
set -euo pipefail
url="${1:?site url}"; commit="${2:?commit}"
tries="${VERIFY_TRIES:-40}"; pause="${VERIFY_PAUSE:-10}"

for n in $(seq 1 "$tries"); do
  body="$(curl -fsS --max-time 10 "$url/health" 2>/dev/null || true)"
  if [[ "$body" == *'"status":"healthy"'* && "$body" == *"\"commit\":\"$commit\""* ]]; then
    echo "Verified on try $n: $body"
    exit 0
  fi
  echo "Try $n: ${body:-no answer yet}"
  sleep "$pause"
done
echo "FAILED: $url is not serving commit $commit" >&2
exit 1
