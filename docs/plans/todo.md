# Airraid: from design to first release

Repositories: `playmaker` (library), `github-toolkit` (shared skills and repository scaffolding), `infra-github` (GitHub resources), `infra-yamat47` (Cloudflare and DNS), `airraid` (the application).
Items in the same phase do not depend on each other. Each phase depends on the one before it unless noted.

Assumptions confirmed: `airraid` is private; the production host is `airraid.yamat47.workers.dev` (the `yamat47.me` zone is on Route 53, so a custom domain is a separate decision, see Phase 5).

## Phase 0: can start now, in parallel

- [ ] `playmaker`: add `renderPlayToPng(data, options)` to the public API, document it in README and `docs/design.md`, release 0.4.0. Open as https://github.com/yamat47/playmaker/pull/143
- [x] `github-toolkit`: create the repository `yamat47/airraid` with the usual scaffolding (imported skills including `react-patterns`, `.claude` rules, Dependabot, the update-skills workflow). The repository exists; the scaffolding is in Phase 1
- [x] `infra-github`: declare `airraid` (private, branch protection on `main`, the Actions environment `deploy` restricted to `main`) and the repository variable `CLOUDFLARE_ACCOUNT_ID`. PR #40 merged and applied. The token itself is not declared there; the owner creates the environment secret in Phase 5
- [ ] `infra-yamat47`: Cloudflare resources for airraid: D1 database `airraid`, R2 bucket `airraid-snapshots` (https://github.com/yamat47/infra-yamat47/pull/74). The custom domain was left out; the Worker stays on workers.dev
- [ ] Google Cloud (manual): OAuth consent screen (external, basic scopes only) and a web client with the redirect URIs `http://localhost:5175/api/auth/callback/google` (the host port of `make up`) and `https://airraid.yamat47.workers.dev/api/auth/callback/google`. The client id and secret go into `.dev.vars` (see `.dev.vars.example`) and `wrangler secret`

## Phase 1: `airraid` skeleton (needs the repository)

- [ ] Project layout from `docs/design.md`: `src/web` (two Vite entries), `src/worker` (Hono), `src/shared`, `drizzle/`, `wrangler.jsonc` with static assets, D1 and R2 bindings
- [ ] Toolchain as in the library: pnpm, TypeScript strict, Biome, Docker image and `Makefile` (`check`, `test`, `typecheck`, `lint`, `fix`, `build`, `up`, `down`), `docker/cloud-session-setup.sh`
- [ ] `docs/prd.md`, `docs/design.md`, `CLAUDE.md`, `.claude/rules/testing.md`
- [ ] Install the skills from github-toolkit (the list is also in `CLAUDE.md`). The owner runs this on their machine,
  because `gh skill` is not available in cloud sessions:
  ```sh
  gh skill install yamat47/github-toolkit writing-conventions --agent claude-code --scope project
  gh skill install yamat47/github-toolkit typescript-idioms --agent claude-code --scope project
  gh skill install yamat47/github-toolkit react-patterns --agent claude-code --scope project
  gh skill install yamat47/github-toolkit github-actions-workflows --agent claude-code --scope project
  gh skill install yamat47/github-toolkit test-audit --agent claude-code --scope project
  gh skill install yamat47/github-toolkit review-pr --agent claude-code --scope project
  gh skill install yamat47/github-toolkit review-dependency-bump --agent claude-code --scope project
  gh skill install yamat47/github-toolkit review-skill-update --agent claude-code --scope project
  gh skill install yamat47/github-toolkit create-pr --agent claude-code --scope project
  gh skill install yamat47/github-toolkit grill-me --agent claude-code --scope project
  gh skill install yamat47/github-toolkit skill-creator --agent claude-code --scope project
  ```
- [ ] Enable "Allow GitHub Actions to create and approve pull requests" (Settings > Actions > General) before the first run of the update-skills workflow
- [x] Replace the placeholder `database_id` in `wrangler.jsonc` with the id of the D1 database from Phase 0
- [ ] CI workflow: typecheck, lint, worker tests, build. Playwright is added in Phase 4
- [ ] A placeholder landing page at `/` and the Worker answering `/api/health`

## Phase 2: accounts and data

- [x] Better Auth with the Google provider, sessions in D1. Secrets (`BETTER_AUTH_SECRET`, Google client id and secret) set with `wrangler secret`, never in the repository
- [ ] Set the three secrets on the deployed Worker with `wrangler secret put` (the owner, once the Google client exists; the commands are in Phase 5)
- [x] `/` redirects signed-in users to `/playbooks`; `/playbooks` requires sign-in
- [x] Drizzle schema and migrations: `playbooks`, `plays`, `memberships`, `invite_links`, `view_links`, `snapshots`
- [x] `authorize(user, playbook, action)` and the playbook and play API (create, list, read, patch with optimistic locking, reorder, delete)
- [x] Worker tests for authorization and the 409 path

## Phase 3: editor

- [x] Playbook list page and "New playbook"
- [x] Editor page: play rail (add, rename, reorder, delete), one `Playmaker` instance in a ref, `setPlayData` on switch, title and notes panel
- [x] Debounced save through `PATCH /api/plays/<id>` with save status (saving, saved, conflict)
- [x] Conflict handling: load the other version, append the local one as "<title> (copy)"
- [x] Owner's sharing dialog: invite link (create, revoke), members (list, remove)
- [x] `/join/<token>`: sign in, join as editor

## Phase 4: publishing and viewing

- [x] Publish: `publish-plan`, render changed plays with `renderPlayToPng` at 1600 px, upload to R2, create the snapshot. "Unpublished changes" indicator
- [x] View links: create, password (PBKDF2), revoke, regenerate
- [x] The Worker side of the view page: `snapshot.json`, the image route, and `unlock` with the per-token rate limit and the cookie
- [x] View entry `/v/<token>`: password prompt, thumbnail grid, single play with swipe and hash
- [x] Print layout `/v/<token>/print`: cover with table of contents, one landscape page per play
- [x] Playwright flow: sign in, create, edit, publish, open the view link in a second context, open the print layout. Add it to CI

## Phase 5: release

Done in the repository:

- [x] Deploy workflow (`.github/workflows/deploy.yml`): on a push to `main` and by hand, in the environment `deploy`, migrations with `wrangler d1 migrations apply DB --remote`, then `wrangler deploy`. CI runs `wrangler deploy --dry-run` so a broken `wrangler.jsonc` fails before `main`
- [x] `BETTER_AUTH_URL` points at `https://airraid.yamat47.workers.dev` in `wrangler.jsonc`
- [x] Landing page at `/` with sign-in, the privacy policy at `/privacy`, the terms at `/terms`. The operator's name, the contact address, and the court of venue are placeholders in `src/web/editor/legal/operator.ts`

The owner, in this order:

- [ ] `infra-yamat47`: https://github.com/yamat47/infra-yamat47/pull/74 is merged, but its apply needs the `apply` token re-issued with Workers R2 Storage Edit (the README of the Cloudflare stack lists the permissions). If the apply has not succeeded yet, re-issue the token and rerun it, so that the database `airraid` and the bucket `airraid-snapshots` exist
- [ ] Review the privacy policy and the terms and fill in `OPERATOR_NAME`, `CONTACT_EMAIL`, and `COURT_OF_VENUE` in `src/web/editor/legal/operator.ts`. The pages must be live before the consent screen is published
- [ ] Set the three secrets on the Worker, once, from a machine with a Cloudflare login (the Worker does not have to exist yet; `wrangler secret put` creates a draft):
  ```sh
  pnpm exec wrangler secret put BETTER_AUTH_SECRET     # openssl rand -base64 32
  pnpm exec wrangler secret put GOOGLE_CLIENT_ID
  pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET
  ```
- [ ] Create the secret `CLOUDFLARE_API_TOKEN` in the `deploy` environment of the airraid repository (Settings > Environments) with a Cloudflare API token that has Workers Scripts, D1, and Workers R2 Storage Edit. infra-github declares the environment and the repository variable `CLOUDFLARE_ACCOUNT_ID`, not the secret
- [ ] First deploy: merge this stack into `main` and watch the Deploy workflow. Check `https://airraid.yamat47.workers.dev/api/health`, then sign in
- [ ] Google OAuth consent screen to "In production" with the redirect URI `https://airraid.yamat47.workers.dev/api/auth/callback/google` on the web client and these URLs on the consent screen:
  - Application home page: `https://airraid.yamat47.workers.dev/`
  - Privacy policy: `https://airraid.yamat47.workers.dev/privacy`
  - Terms of service: `https://airraid.yamat47.workers.dev/terms`
- [ ] Custom domain decision: stay on workers.dev, or point a name under `yamat47.me` (Route 53) at the Worker. A move changes `BETTER_AUTH_URL`, the redirect URI, the consent screen URLs, `homepage` in `package.json`, and the URL in `deploy.yml` together
- [ ] First real playbook: 20 plays, published, opened on a phone, printed to PDF. Fix what that shows
- [ ] `playmaker` README and `playmaker-demo` footer: mention Airraid as the product built on the library
