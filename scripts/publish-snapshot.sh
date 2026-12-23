#!/usr/bin/env bash
# Explicitly run this on the approved collector host after reviewing the data source's terms.
# Only the normalized snapshot is uploaded, never the SQLite database or secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
repo="szkocot/air-quality-map"
tag="airmap-data"
path="outputs/airmap-snapshot.json.gz"
mkdir -p outputs
npm run snapshot -- "$path"
error="$(mktemp)"
trap 'rm -f "$error"' EXIT
if gh api "repos/$repo/releases/tags/$tag" >/dev/null 2>"$error"; then
  gh release upload "$tag" "$path" --repo "$repo" --clobber
elif grep -q 'HTTP 404' "$error"; then
  gh release create "$tag" "$path" --repo "$repo" --target main --prerelease --title "AirMap data snapshot" --notes "Latest normalized InPost measurements and rolling seven-day observation history; not a software release."
else
  cat "$error" >&2
  exit 1
fi
gh workflow run deploy-pages.yml --ref main --repo "$repo"
