#!/usr/bin/env bash
# Restores <directory>/schema.sql and data.sql into an empty local D1, the way docs/recovery.md does,
# and fails when that does not work or gives a database without users or with broken references.
set -euo pipefail

directory="$1"
state="$(mktemp -d)"
trap 'rm -rf "$state"' EXIT

wrangler_local() {
  pnpm exec wrangler d1 execute restored --local --persist-to "$state" \
    --config .github/workflows/backup/wrangler.jsonc "$@"
}

# An error of SQLite can quote the statement, and the statement holds the row. The log is public.
for file in schema.sql data.sql; do
  if ! wrangler_local --file="$directory/$file" > /dev/null 2>&1; then
    echo "::error::$file cannot be restored. The error can quote a row, so it is not shown"
    exit 1
  fi
done

counts="$(wrangler_local --json --command "
  select (select count(*) from user) as users,
         (select count(*) from pragma_foreign_key_check) as broken" 2> /dev/null)"
if ! jq -e '.[0].results[0] | .users > 0 and .broken == 0' <<< "$counts" > /dev/null; then
  echo "::error::The restored database has no users or has broken references"
  exit 1
fi
