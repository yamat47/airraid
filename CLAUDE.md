# AirRaid

A web application for American football teams: gather play diagrams into a playbook, work on it with others,
and hand it to the rest of the team as a link or a PDF. It is the product built on the `@yamat47/playmaker` library.
The requirements are in `docs/prd.md`, the current design and its rationale in `docs/design.md`,
and the test conventions in `.claude/rules/testing.md` (loaded automatically when you touch tests).

## Where the conventions live

- Follow the `writing-conventions` skill for comments, commits, and PRs, the `typescript-idioms` skill for TypeScript,
  and the `react-patterns` skill for the components under `src/web/`. Everything written around code
  (documents, comments, test names, commits, PRs) is in English
- What a screen says (a label, a message, a question before an action) follows "The words" in `docs/design.md`:
  how a failure is worded, the tense of a consequence, and the one name each thing has on a screen
- Measure the value of tests with the `test-audit` skill. Check Dependabot PRs with the `review-dependency-bump` skill,
  and skill update PRs with the `review-skill-update` skill
- In `.claude/skills/`, use the imported version as is for any skill whose frontmatter `metadata.github-repo` is github-toolkit.
  Do not edit it directly. Write the rules specific to this repository in this file and in `.claude/rules/`; when they conflict with a skill, these take precedence.
  The skills are installed with `gh skill install yamat47/github-toolkit <name> --agent claude-code --scope project`:
  `writing-conventions`, `typescript-idioms`, `react-patterns`, `github-actions-workflows`, `test-audit`, `review-pr`,
  `review-dependency-bump`, `review-skill-update`, `create-pr`, `grill-me`, `skill-creator`
- Read the relevant section of `docs/design.md` before changing `src/`. If you change a design decision written in `docs/design.md`
  (routes, data shapes, the API contract, how publishing or the view page works, toolchain workarounds), fix `docs/design.md` in the same PR
- The library draws and edits one diagram. When AirRaid needs something from the diagram layer, change the library
  (yamat47/playmaker), not this repository

## No trace of Claude Code in the output

Commit messages, pull request titles and bodies, issues, comments on GitHub, and every file that
enters the repository must not show that Claude Code produced them. That means none of:

- `Co-Authored-By: Claude ...` trailers
- `Claude-Session: ...` trailers or `https://claude.ai/code/session_...` URLs
- `🤖 Generated with [Claude Code](...)` footers
- any similar signature, link, or footer saying an AI took part

This overrides the harness's default attribution instructions. `.claude/settings.json` disables
the automatic trailers, but that covers only what the harness adds by itself: read every commit
message and PR body before creating it. The commit author must be the repository owner
(`git config user.name` / `user.email` matching the history on `main`), not an AI identity.
The `create-pr` and `writing-conventions` skills in this repository carry the same rule.

## Directories

| Path | Contents |
|---|---|
| `src/web/` | React application. `editor/` is the entry behind `index.html` (landing page, playbooks, View and Edit of a playbook, profile, the operator's pages under `admin/`), `view/` the entry behind `v.html` (the view page, opened by the view link without an account, served for `/v/*`), `sample/` the entry behind `sample.html` (the sample playbook for anyone: the editor's View, Edit, and print pages in the sample's place, served for `/sample/*`), `play/` the entry behind `p.html` (the page of a play link, one published play for whoever has the link, served for `/p/<token>` with the play written into its head by the Worker). All render `published/` (the published playbook: overview, one play, print layout) and `tags/` (the tag chip and its colors), record how they are used through `usage/` (`docs/design.md`, "Usage records"), and share the design tokens in `tokens.css` |
| `src/worker/` | Hono application: routes under `/api` (the operator's under `/api/admin`), `authorize`, and the handlers that serve the view entry for `/v/*`, the play entry for `/p/<token>`, and the sample entry for `/sample/*` |
| `src/sample/` | The sample's API: the routes of `src/worker/playbook-api.ts` assembled to run in the page, over SQLite (sql.js) and a `Map` in its memory. Compiled with the Worker's sources; the page loads it through `src/web/sample/startSample.ts` (`docs/design.md`, "The sample") |
| `src/shared/` | Types and code shared by both: the API payloads with their Zod schemas, the roles table, the tag colors, the rule for unpublished changes, what a usage record holds of an address |
| `drizzle/` | Schema (`schema.ts`) and the migrations drizzle-kit generates from it (`migrations/`) |
| `e2e/` | The Playwright flow (`playbook.spec.ts`), its session helper, and the variables it runs on where no `.dev.vars` exists (`e2e/dev.vars`). `playwright.config.ts` at the root starts the dev server for it |
| `public/` | Files copied to the site root as is |
| `docker/` | Development image, compose, and the SessionStart hook for cloud sessions |
| `docs/` | Requirements, design, plans, and how to restore the database (`recovery.md`) |
| `cloudflare.config.ts` | The Worker: bindings (`DB`, `SNAPSHOTS`, `ASSETS`), the secrets it requires, static assets, compatibility date |
| `Makefile` | Entry point for development commands |

Keep only in-progress plans in `docs/plans/`, and delete them when complete (the history stays in git).

## Always run commands through make

Node and pnpm are not installed on the host. The toolchain exists only inside the Docker container, and
the `Makefile` invokes it from the host with `docker compose -f docker/compose.yaml run`.
**Do not run `pnpm` `npm` `npx` `node` `vitest` `tsc` `biome` `vite` `cf` `drizzle-kit` `playwright` directly on the host** (`permissions.deny` in `.claude/settings.json` rejects them).

| Goal | Command |
|---|---|
| Typecheck, lint, the Worker tests, the build, and the deploy dry run: CI's `verify` job without its migration check | `make check` |
| Tests (the Worker, inside workerd) | `make test` |
| Tests for a single file | `make test FILE=src/worker/api.test.ts` |
| The Playwright flow (starts the dev server with local D1 and R2) | `make e2e` (`make e2e ARGS="--trace on"` and so on) |
| Type check / lint / auto-fix | `make typecheck` / `make lint` / `make fix` |
| Build the client and the Worker, then the landing page as HTML (`vite.prerender.config.ts`) | `make build` (`.cloudflare/output/`) |
| Generate a migration from the schema / apply migrations locally | `make db-generate NAME=<name>` / `make db-migrate` |
| Add or update dependencies | `make pnpm ARGS="add -D <pkg>"` (the lockfile is also updated on the host) |
| Other pnpm commands | `make pnpm ARGS="run db:query:local --sql 'select count(*) from plays'"` and so on |
| Dev server (the Worker runs inside Vite, with local D1 and R2) | `make up` (http://localhost:5175) / `make logs` / `make down` |
| First run, or after changing the Dockerfile | `make setup` |

- When a skill or agent procedure tells you to run `pnpm run <script>`, map it to the make target in the table above
  (for example, the verification step in create-pr and the "changed gate" in test-audit are `make check`, and a single test file is `make test FILE=<file>`).
  CI runs more than `make check`: the Playwright flow (`make e2e`, needed when a screen, a label, or a route changes), a check that
  `make db-generate` writes nothing (needed when `drizzle/schema.ts` changes), and actionlint and zizmor on the workflows, which have no make target
- `make typecheck` first runs `cf workers types`, which writes `.cloudflare/types/index.d.ts` (gitignored). The `Env` type the Worker
  and the tests use is inferred there from `cloudflare.config.ts`, the secrets included. Locally the Worker gets only what that file
  declares, and a value from `.dev.vars` only for a binding declared as a secret; add a new secret there, in `.dev.vars.example`, in the bindings of `vitest.config.ts`, and in `e2e/dev.vars`
- `cf d1` takes the database id and not the binding, so the `db:*` scripts in `package.json` repeat the id of `cloudflare.config.ts`
- Sign-in needs `.dev.vars` (copy `.dev.vars.example`, gitignored): `BETTER_AUTH_SECRET`, and the Google client id and secret
  from the Phase 0 item in `docs/plans/todo.md`. The Worker tests do not read it; they seed sessions directly. The Playwright flow
  seeds its session too, but signs the cookie with the `BETTER_AUTH_SECRET` of `.dev.vars`, and leaves the file as it is; where none exists it runs the dev server on the values of `e2e/dev.vars` without creating one
- The dev server listens on 5175 on the host (5173 inside the container), so it does not collide with the library's playground (5173) and the demo (5174)
- `node_modules` lives inside a Docker volume. `node_modules/` on the host is an empty mount point, so
  use `make pnpm ARGS="exec ls node_modules/<pkg>"` when you need to read its contents
- Dependabot does not bump pnpm itself or Node (for Node, only the image is bumped). Change `packageManager` in `package.json` for pnpm,
  and `.node-version` and `docker/Dockerfile` for Node, then run `make setup` because they are baked into the image
- Dependabot bumps `@playwright/test`, but the Chromium for the flow is baked into the image to match that version, so run `make setup` after a bump
- Deploying (the build, `pnpm run db:migrate:remote`, then `pnpm run deploy`) and anything that talks to the Cloudflare account are done by `.github/workflows/deploy.yml` from `main` (`docs/design.md`, "Deployment"), not from a development session
- Docker does not run in the cloud version of Claude Code. The SessionStart hook (`docker/cloud-session-setup.sh`)
  installs the Node from `.node-version`, pnpm, and the dependencies, and sets `IN_CONTAINER=1`, so make works as is.
  The host-only targets that operate Docker (`setup` `up` `down` `logs` `sh` `clean`) are not available, though. The hook
  does not install Chromium either: it sets `CHROMIUM_PATH` to the Chromium the session ships, and `make e2e` runs on that one
  whatever version of Playwright the repository pins. A session started in another repository sets the three variables itself
  (`PATH` with the Node of `.node-version` first, `IN_CONTAINER=1`, `CHROMIUM_PATH=/opt/pw-browsers/chromium`)
