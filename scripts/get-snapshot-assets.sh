#!/usr/bin/env bash
set -euo pipefail
repo="${GITHUB_REPOSITORY:?missing GITHUB_REPOSITORY}"
dir="${1:?missing destination}"
mkdir -p "$dir"
error="$(mktemp)"
trap 'rm -f "$error"' EXIT
if gh api "repos/$repo/releases/tags/airmap-data" --jq '.assets[].name' > "$dir/assets.txt" 2>"$error"; then
  for asset in airmap-snapshot.json.gz airmap-snapshot-a.json.gz airmap-snapshot-b.json.gz airmap-paused.txt; do
    if grep -Fxq "$asset" "$dir/assets.txt"; then
      gh release download airmap-data --repo "$repo" --pattern "$asset" --dir "$dir"
    fi
  done
elif grep -q 'HTTP 404' "$error"; then
  : > "$dir/assets.txt"
else
  cat "$error" >&2
  exit 1
fi
