#!/usr/bin/env bash
# Build the real archive the same way everywhere: download the audited release, import it, upgrade when asked.
# Usage: DATABASE_URL=... bash scripts/prepare-real-archive.sh v2026.17.0|v2026.23.0 [download directory]
# The database must be empty or already hold an audited release; nothing is ever downgraded.
set -euo pipefail
release="${1:-}"
case "$release" in v2026.17.0|v2026.23.0) ;; *) echo "Usage: bash scripts/prepare-real-archive.sh v2026.17.0|v2026.23.0 [directory]" >&2; exit 1 ;; esac
: "${DATABASE_URL:?Set DATABASE_URL}"
cd "$(dirname "$0")/.."
folder="${2:-.grid-atlas/f1db}"
fetch() {
  mkdir -p "$folder/$1"
  for file in checksums_sha256.txt f1db-json-splitted.zip; do
    [ -s "$folder/$1/$file" ] || curl --fail --silent --show-error --location --retry 3 --retry-delay 2 "https://github.com/f1db/f1db/releases/download/$1/$file" -o "$folder/$1/$file"
  done
}
fetch v2026.17.0
bash scripts/import-f1db.sh "$folder/v2026.17.0/f1db-json-splitted.zip" "$folder/v2026.17.0/checksums_sha256.txt"
if [ "$release" = v2026.23.0 ]; then
  fetch v2026.23.0
  python3 scripts/upgrade-f1db.py --baseline "$folder/v2026.17.0/f1db-json-splitted.zip" --archive "$folder/v2026.23.0/f1db-json-splitted.zip" --checksums "$folder/v2026.23.0/checksums_sha256.txt" --report "$folder/upgrade-report.json" --apply
fi
echo "F1DB $release is ready. For the browser suite: F1DB_ARCHIVE=$folder/$release/f1db-json-splitted.zip F1DB_CHECKSUMS=$folder/$release/checksums_sha256.txt"
