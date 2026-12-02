#!/usr/bin/env bash
# Fails if the committed contract artefacts are stale. The diff is printed, because a gate
# whose failure you cannot act on is a gate the team learns to ignore.
set -uo pipefail
cd "$(dirname "$0")/.."
cp contract/openapi.json /tmp/.openapi.prev 2>/dev/null || true
cp contract/routes.snapshot.txt /tmp/.routes.prev 2>/dev/null || true
npx ts-node --transpile-only scripts/emit-contract.ts >/dev/null || { echo "contract: emit failed"; exit 1; }
rc=0
for f in openapi.json routes.snapshot.txt; do
  prev="/tmp/.$(echo "$f" | sed 's/\..*//').prev"
  [ "$f" = "routes.snapshot.txt" ] && prev=/tmp/.routes.prev
  [ "$f" = "openapi.json" ] && prev=/tmp/.openapi.prev
  if ! diff -u "$prev" "contract/$f" > /tmp/.contract.diff 2>/dev/null; then
    echo "::error::backend/contract/$f is stale — run 'pnpm contract:emit' and commit."
    head -60 /tmp/.contract.diff
    rc=1
  fi
done
[ $rc -eq 0 ] && echo "contract: artefacts up to date"
exit $rc
