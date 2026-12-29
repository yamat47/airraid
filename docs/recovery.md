# Restoring the production database

Which way back depends on what happened. Why there are two kinds of backup is in `docs/design.md`, "Backups".

| What happened | Way back |
|---|---|
| A coach deleted a play, up to 30 days ago | "Deleted" in the rail of the playbook. The database is not touched |
| A bug or a migration damaged data, up to 7 days ago | [A. Go back in time](#a-go-back-in-time) |
| The D1 database was deleted, up to 7 days ago | [B. Undelete the database](#b-undelete-the-database) |
| The damage is older than 7 days, or the Cloudflare account is gone | [C. Rebuild from a dump](#c-rebuild-from-a-dump), up to 28 days back |

None of these has been run against production yet.

## Before you start

The commands run on the owner's machine, in this repository, with an API token that has D1 Edit:

```sh
export CLOUDFLARE_API_TOKEN=...
export CLOUDFLARE_ACCOUNT_ID=...
DB=0f27f815-be67-4108-8c74-95815bb0faff
run() { docker compose -f docker/compose.yaml run --rm -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID workspace pnpm exec "$@"; }
```

A dump holds email addresses, sign-in tokens, and every playbook. Keep it out of the repository, which is public, and delete it afterwards. `*.sql` at the root is gitignored for this.

## A. Go back in time

D1's Time Travel overwrites the whole database in place. Every edit made since that moment is lost, for all coaches; one playbook cannot be restored alone.

1. If the cause is still at work, stop it first: revert the commit on `main` and let it deploy
2. Save the state as it is now, to compare with later and to rescue edits from:

   ```sh
   run wrangler d1 export airraid --remote --output=before.sql
   ```

3. Choose the moment, in UTC (Japan is 9 hours ahead). For a migration, the step "Record the point to return to" of the Deploy run printed a bookmark from right before it, which goes to `--bookmark` in place of `--timestamp`
4. Restore. Write down the previous bookmark it prints: restoring to that one undoes this step

   ```sh
   run cf d1 time-travel restore $DB --timestamp "2026-12-29T03:00:00Z"
   ```

5. If the moment is before a migration, run the Deploy workflow on `main` by hand. The record of applied migrations went back too, so it applies the missing ones
6. Go through [After a restore](#after-a-restore)

## B. Undelete the database

```sh
run cf d1 undelete $DB
```

It has to happen within 7 days of the deletion. Afterwards Time Travel reaches back only to the undeletion.

## C. Rebuild from a dump

1. If the old database can still be reached, export it to `before.sql` as in A. Then download the newest dump from before the damage. The names are the times in UTC:

   ```sh
   aws s3 ls s3://yamat47-airraid-backup-production/airraid/ --profile yamat47
   aws s3 cp s3://yamat47-airraid-backup-production/airraid/<name>.tar.gz . --profile yamat47
   tar -xzf <name>.tar.gz
   ```

2. Create an empty D1 database (`run cf d1 create --help`) and restore into it, the schema first:

   ```sh
   run wrangler d1 execute <new name> --remote --file=schema.sql
   run wrangler d1 execute <new name> --remote --file=data.sql
   ```

3. Put the new id in place of the old one in `cloudflare.config.ts` and in the `db:*` scripts of `package.json`, and the new name into `.github/workflows/backup/dump.sh`, then deploy from `main`
4. Point infra-yamat47's `cloudflare_d1_database.airraid` at the new database
5. Go through [After a restore](#after-a-restore)

When the Cloudflare account is gone as well, the Worker, the R2 bucket, and the three secrets have to be set up first ("Deploy" in `README.md`).

## After a restore

- `/api/health` answers, and a sign-in reaches the playbooks
- The numbers of users, playbooks, and plays are what you expect
- Whoever deleted their account after the restored moment is back. Delete them again: the users of the restored database that `before.sql` does not have
- The images on R2 did not go back with the database. A playbook that was published again after the restored moment, or deleted after it, has a snapshot whose images are gone: players see empty frames, and publishing fails, because the publish plan takes the unchanged plays for rendered. Delete those snapshots, the ones whose id is not in `before.sql`, and ask the coaches to publish again:

  ```sh
  run cf d1 query $DB --sql "delete from snapshots where id in ('...')"
  ```

  After a rebuild in a new account, that is every snapshot
