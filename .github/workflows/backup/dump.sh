#!/usr/bin/env bash
# Writes the production database to <directory>/schema.sql and <directory>/data.sql.
#
# Two files, because a single dump of this database cannot be restored: it creates a table and
# inserts its rows before it creates the tables those rows reference, and D1 refuses the insert.
set -euo pipefail

directory="$1"
mkdir -p "$directory"

# wrangler prints a link that downloads the dump without credentials, and the log is public.
export_database() {
  if ! pnpm exec wrangler d1 export airraid --remote --skip-confirmation "$@" > /dev/null 2>&1; then
    echo "::error::wrangler d1 export failed. Its output can hold a link to the dump, so it is not shown"
    exit 1
  fi
}

export_database --no-data --output="$directory/schema.sql"
export_database --no-schema --output="$directory/data.sql"
