#!/usr/bin/env bash
# Sends an error to Better Stack, which notifies Slack as it does for an error of the application
# ("Monitoring" in docs/design.md).
set -euo pipefail

# https://<key>@<host>/<project>
dsn="$(grep -oE 'https://[^"@]+@[^"/]+/[0-9]+' src/shared/monitoring.ts)"
[[ "$dsn" =~ ^https://([^@]+)@([^/]+)/([0-9]+)$ ]]
key="${BASH_REMATCH[1]}"
url="${REPORT_ORIGIN:-https://${BASH_REMATCH[2]}}/api/${BASH_REMATCH[3]}/envelope/"

event_id="$(tr -d '-' < /proc/sys/kernel/random/uuid)"
jq -nc --arg id "$event_id" --arg run "$RUN_URL" '
  { event_id: $id },
  { type: "event" },
  {
    event_id: $id,
    timestamp: now,
    platform: "other",
    level: "error",
    environment: "production",
    transaction: "backup",
    exception: { values: [{ type: "BackupFailed", value: "The daily database backup failed: \($run)" }] }
  }' |
  curl -fsS --retry 3 --max-time 30 -o /dev/null \
    -H "Content-Type: application/x-sentry-envelope" \
    -H "X-Sentry-Auth: Sentry sentry_version=7, sentry_client=airraid-backup/1.0, sentry_key=$key" \
    --data-binary @- "$url"
