#!/usr/bin/env bash
# Uploads <directory> to the backup bucket as one archive, named after the time in UTC.
set -euo pipefail

directory="$1"
archive="$(mktemp)"
tar -czf "$archive" -C "$directory" schema.sql data.sql

# The role may only add objects, not replace one: a write without --if-none-match is denied.
aws s3api put-object \
  --bucket "$BUCKET" \
  --key "airraid/$(date -u +%Y-%m-%dT%H%M%SZ).tar.gz" \
  --body "$archive" \
  --if-none-match '*' > /dev/null
