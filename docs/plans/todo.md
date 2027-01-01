# AirRaid: from design to first release

Repositories: `playmaker` (library), `github-toolkit` (shared skills and repository scaffolding), `infra-github` (GitHub resources), `infra-yamat47` (Cloudflare and DNS), `airraid` (the application).
Items in the same phase do not depend on each other. Each phase depends on the one before it unless noted.

Assumptions confirmed: `airraid` was private at first and is public by the owner's decision of 2026-12-29; the production host is `airraid.yamat47.me`, relayed to `airraid.yamat47.workers.dev` (`docs/design.md`, "The public address").

## Phase 0: can start now, in parallel

- [x] `playmaker`: add `renderPlayToPng(data, options)` to the public API, document it in README and `docs/design.md`, release 0.4.0. AirRaid depends on `^0.4.0` and publishes with it
- [x] `github-toolkit`: create the repository `yamat47/airraid` with the usual scaffolding (imported skills including `react-patterns`, `.claude` rules, Dependabot, the update-skills workflow). The repository exists; the scaffolding is in Phase 1
- [x] `infra-github`: declare `airraid` (private, branch protection on `main`, the Actions environment `deploy` restricted to `main`) and the repository variable `CLOUDFLARE_ACCOUNT_ID`. PR #40 merged and applied. The token itself is not declared there; the owner creates the environment secret in Phase 5
- [x] `infra-yamat47`: Cloudflare resources for airraid: D1 database `airraid`, R2 bucket `airraid-snapshots`, both with the location hint `apac` (https://github.com/yamat47/infra-yamat47/pull/74). The apply job of the Cloudflare stack has succeeded on `main` since (last seen 2026-12-04). The custom domain was left out; the Worker stays on workers.dev
- [x] Google Cloud (manual): the project `yamat47-airraid` (declared in infra-yamat47), OAuth consent screen (external, basic scopes only, publishing status Testing) and a web client with the redirect URIs `http://localhost:5175/api/auth/callback/google` (the host port of `make up`) and `https://airraid.yamat47.workers.dev/api/auth/callback/google`. The client id and secret go into `.dev.vars` (see `.dev.vars.example`) and `wrangler secret`

## Phase 1: `airraid` skeleton (needs the repository)

- [x] Project layout from `docs/design.md`: `src/web` (two Vite entries), `src/worker` (Hono), `src/shared`, `drizzle/`, `wrangler.jsonc` with static assets, D1 and R2 bindings
- [x] Toolchain as in the library: pnpm, TypeScript strict, Biome, Docker image and `Makefile` (`check`, `test`, `typecheck`, `lint`, `fix`, `build`, `up`, `down`), `docker/cloud-session-setup.sh`
- [x] `docs/prd.md`, `docs/design.md`, `CLAUDE.md`, `.claude/rules/testing.md`
- [x] Install the skills from github-toolkit (the list and the command are in `CLAUDE.md`). All eleven are in `.claude/skills/` at v1.16.0, installed with `gh skill install`, which works in a cloud session once github-toolkit is attached to it
- [ ] Enable "Allow GitHub Actions to create and approve pull requests" (Settings > Actions > General) before the first run of the update-skills workflow
- [x] Replace the placeholder `database_id` in `wrangler.jsonc` with the id of the D1 database from Phase 0
- [x] CI workflow: typecheck, lint, worker tests, build. Playwright is added in Phase 4
- [x] A placeholder landing page at `/` and the Worker answering `/api/health`

## Phase 2: accounts and data

- [x] Better Auth with the Google provider, sessions in D1. Secrets (`BETTER_AUTH_SECRET`, Google client id and secret) set with `wrangler secret`, never in the repository
- [x] Set the three secrets on the deployed Worker with `wrangler secret put` (the owner, once the Google client exists; the commands are in Phase 5)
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
- [x] Landing page at `/` with sign-in, the privacy policy at `/privacy`, the terms at `/terms`. The operator's name, the contact address, and the court of venue are constants in `src/web/editor/legal/operator.ts`

The owner, in this order:

- [ ] Review the privacy policy and the terms before the consent screen is published. The operator's name, the contact address, and the court of venue are filled in
- [x] Set the three secrets on the Worker, once, from a machine with a Cloudflare login (the Worker does not have to exist yet; `wrangler secret put` creates a draft):
  ```sh
  pnpm exec wrangler secret put BETTER_AUTH_SECRET     # openssl rand -base64 32
  pnpm exec wrangler secret put GOOGLE_CLIENT_ID
  pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET
  ```
- [x] Create the secret `CLOUDFLARE_API_TOKEN` in the `deploy` environment of the airraid repository (Settings > Environments) with a Cloudflare API token that has Workers Scripts, D1, and Workers R2 Storage Edit. infra-github declares the environment (only `main` may use it) and the repository variable `CLOUDFLARE_ACCOUNT_ID`, not the secret
- [x] First deploy: the Deploy workflow ran on the merge of #6 (2026-12-19), `https://airraid.yamat47.workers.dev/api/health` answers, and the owner signed in with Google
- [ ] `make setup`, then `make e2e`, on the owner's machine: the development image gets Chromium for the Playwright flow, and the image could not be rebuilt in a cloud session. If the `node` user cannot start Chromium, add `chmod -R 777 /ms-playwright` after the install in `docker/Dockerfile`
- [ ] Google OAuth consent screen to "In production" with the redirect URI `https://airraid.yamat47.me/api/auth/callback/google` on the web client and these URLs on the consent screen:
  - Application home page: `https://airraid.yamat47.me/`
  - Privacy policy: `https://airraid.yamat47.me/privacy`
  - Terms of service: `https://airraid.yamat47.me/terms`

After the first deploy:

- [ ] Backups (`docs/design.md`, "Backups"): start the Backup workflow by hand once and see the dump in the bucket. Then rehearse A and C of `docs/recovery.md` once on a D1 database made for it, before the launch
- [ ] Monitoring (`docs/design.md`, "Monitoring"): the owner connects Slack to the application on Better Stack's free plan. Then check on the deployed site that an error reaches Slack, that traces arrive, and that no request runs over the 10 ms of CPU
- [ ] The Worker runs on the Workers Free plan (the owner's decision of 2026-12-16; the use is small), where a request has 10 ms of CPU. The PBKDF2 count was lowered to 20,000 for it (`docs/design.md`, "Data"); nothing else was measured against the limit, because CPU time on Cloudflare cannot be measured from a development machine. After signing in, publishing the 20 plays, and unlocking a link with a password, open the Worker's Metrics > Errors > Invocation Statuses in the Cloudflare dashboard and look for `Exceeded CPU Time Limits`. A request that runs over answers Error 1102 to the browser
- [ ] First real playbook on the deployed site, against PRD 6: 20 plays built without instructions, published, opened on a phone, printed to PDF, and two users editing different plays on the same evening. Fix what that shows, one issue each; how a diagram looks (the wave of a motion, the arrow of each kind of route) is fixed in `playmaker`, released, and taken in here
- [ ] Seen on a 20-play playbook on the dev server, to settle while using the real one:
  - The print page puts the diagram on the left two thirds of the sheet and leaves the lower third empty; a larger diagram with the note under or beside it would use the page
- [ ] The move to `airraid.yamat47.me` (the owner's decision of 2026-12-29): on the deployed site, sign in at the new address, publish, open a view link with a password, and open a view and an invite link of the workers.dev address
- [ ] `playmaker` README and `playmaker-demo` footer: mention AirRaid as the product built on the library
- [ ] `cf deploy` creates the R2 bucket the configuration names when the account has none of that name and the deployed Worker has no such binding yet (`--provision`, on by default, as in wrangler before it). That would put a bucket outside infra-yamat47. `--no-provision` in the `deploy` script makes such a deploy fail instead; it was left off so that the first deploys through `cf` run on its defaults
- [ ] Seen while drawing a playbook from nothing on the dev server, as a user would (2026-12-19):
  - A new play starts on an empty field, and the players go on one at a time, without labels. The library ships formations and whole plays (`FORMATION_PRESETS`, `PLAY_PRESETS`, `loadFormation`, `replacePlayData`) and leaves the picker to the host. AirRaid has no picker of them (PRD 5). A playbook's own templates (PRD 3.3) are how a play now starts with players on the field: a new playbook has two, and an empty field offers them. The labels are still typed one at a time when a template is drawn
  - A motion is drawn dashed. On paper it is drawn as a wave; the library's design defers that and the arrowheads per kind of route until it has been tried here (`playmaker`, `docs/design.md`, "What the library does not have")
- [ ] Found by the code audit of 2026-12-19 and left alone, because each needs a decision the PRD does not make, a device this was not run on, or a change that is not a repair:
  - Two publishes at the same moment: when a play was saved between their plans, the snapshot that lands last can point at an image the other one has just deleted, and viewers see an empty frame for that play until the next publish. Closing it means `POST .../snapshots` answering 409 when the snapshot changed under it (compare-and-swap on the previous snapshot), which changes the publish contract
  - The privacy policy says "two cookies" and lists what a sign-in stores. Better Auth also sets a state cookie for the minutes of the Google redirect, and keeps the browser's user agent (and the IP address, when the request carries one) with each session. The wording is the operator's
  - `env(safe-area-inset-bottom)` under the previous and next bar is 0 unless `v.html` asks for `viewport-fit=cover`. On an iPhone with a home indicator, check whether the bar sits under it
  - A note of more than about 29 lines does not fit the play's printed page and runs on to the next in the same narrow column. Nothing is cut. It belongs with the decision about how the print page uses the sheet above
  - Signing out within the 800 ms pause after an edit, or while "Not saved" is shown, loses that edit: the session is gone before the workspace sends it. A save that answers 401 (the session ended elsewhere) still reads "Not saved" with a Retry that cannot work until the user signs in again in another tab
  - To try on real devices: the pinch on the play screen on an iPhone and an Android phone, and typing a Japanese title into the rename field with an input method on macOS
- [x] `@yamat47/playmaker` 0.5.0 is on npm (https://github.com/yamat47/playmaker/pull/156) and the dependency is on it: the two rules in `src/web/editor/editor.css` that served 0.4 are gone
- [x] `@yamat47/playmaker` 0.6.0 is on npm (https://github.com/yamat47/playmaker/pull/157) and the dependency is on it: the toolbar of the diagram is square, flat, and outlined in ink like the controls around it
- [ ] The look was checked in Chromium only, like the screens before it. To look at in Safari and Firefox and on real devices: the shade of a filled button (`color-mix` in a gradient), the ring of the keyboard's place, the switch, the list's columns (a container query), the account menu opening over its button in the sidebar, Inter beside a Japanese title in Noto Sans JP in the rail and on the view page, and the colors of the tags on a phone in daylight
- [ ] In a window about 700px wide the library's "Flip left and right" control is cut off in Edit (it fits from 800px). It was so before the new look. A narrow Edit is not a case the PRD names; if it becomes one, the toolbar's two-row layout is the library's to change
- [ ] The owner's account was created before user IDs: the welcome screen asks for one at the next visit. Nothing has to be migrated by hand. An Edit tab left open across the deploy is answered 403 `profile_required` on every save and reads "Not saved" until it is reloaded, so deploy with no such tab open
- [ ] The scheduled handler has run only in the tests. After the deploy, read the Worker's log for its first run at 18:00 UTC
- [ ] To try on real devices and browsers, since the screens were looked at in Chromium only: dragging a play by its handle in Safari and Firefox, the popovers (the account menu, the switcher, the tag picker) in both, `field-sizing` on the play's title (the `size` attribute stands in where it is missing), and the tag filter on a phone, and the two-line title of a row of the rail (a line clamp on a flex item) with the tooltip that reads the whole title
- [ ] The user's pages at the width of a phone were looked at in Chromium only. To try on an iPhone and an Android phone: that the switcher's search and the password of the view link do not zoom the page when they take the focus, whether the two read-only link fields of Share (14px) do when tapped, and that the switcher opens inside the window in Safari
- [ ] The enlarged diagram was tried in Chromium's phone emulation only. To try on an iPhone and an Android phone: that it is turned a quarter while the phone is upright and lies straight once the phone has turned with it, that Android's back button puts it away and leaves the play, that a pinch still zooms inside it, that the page under it does not scroll in Safari, and that the focus is back on the diagram after it is put away
- [ ] What a link to AirRaid looks like from outside can only be seen once it is deployed, because the preview's image has an absolute address. To try: that `https://airraid.yamat47.me/og.png` and `/apple-touch-icon.png` answer through the relay; the preview of `/`, of an invite link, and of a view link pasted into LINE, Slack, and X, each at an address the service has not drawn before (a query string makes one), since a service keeps the picture it fetched and `og.png` has been replaced since the first deploy; the icon of a page added to an iPhone's home screen; and the "Sign in with Google" picture in Safari and Firefox
- [ ] The landing page says a higher price is announced before it applies. To decide before any price: how the announcement reaches a user (a band over the signed-in pages is the means at hand, since AirRaid sends no email), and how long before. The terms still say "free of charge" and change with them
- [ ] The landing page was looked at in Chromium only, at a desk's width and a phone's. To look at in Safari and Firefox and on a real phone: the headline's `text-wrap: balance`, the phone standing in front of the window from 52rem, and that the two buttons are one height. The video of drawing played in Chromium only, and what a browser does when it does not play is not reported anywhere. To look at in Safari on a Mac and an iPhone, in Firefox, and on an Android phone: that it starts when it comes into view and starts over at its end, that Play starts it with Reduce Motion on and in Low Power Mode, and that an older phone shows it (H.264 High at level 4.0, 1848 by 1040)
- [ ] Usage records (`docs/design.md`, "Usage records"). The measurement ID is in `src/shared/usage.ts`, and the stream has enhanced measurement and the detection of user-provided data off. Still the owner's, in Google Analytics: data retention at 14 months, and the BigQuery link (project `yamat47-airraid`, location Tokyo, daily export). After the first deploy: look in Analytics' realtime report, and in the next day's BigQuery table, for a `page_location` that holds a token
- [ ] Usage records, still to build: what happens inside the editor, which `playmaker` has to report by kind (the tool taken up, an undo), never by content; a way to send the operator a few words from any page; and the weekly reading of the records
- [ ] Usage records, to decide once there are some: whether city-level location is worth keeping (it can be switched off per region in the property), and registering `screen`, `control`, `area`, and `section` as custom dimensions if the owner wants them in Analytics' own reports (BigQuery has them without)
- [ ] The privacy policy is in English only. If the rule on sending a user's information to third parties in Japan's Telecommunications Business Act applies to AirRaid, it asks for the notice in Japanese; to settle with someone who knows the law, together with how the policy names Google as a recipient abroad
- [ ] Edit on a phone. The owner means to do it as work of its own. Until then Edit keeps its two columns under 40rem, and of the phone layout it has only the header's second row and the larger buttons
- [ ] `playmaker`: export the colors of the toolbar's swatches. The diagrams AirRaid ships (`src/web/editor/starter/diagram.ts`) repeat the three values, and a release that changes one would leave them with a color the user cannot pick again
- [ ] Left for use to decide: sorting the plays by tag, tags on the view page beyond the filter (a table of contents by tag on paper), and whether an editor should see the view link
- [ ] Search (`docs/design.md`, "Outside the page"). The owner's, once it is deployed: add the site to Google Search Console and submit `https://airraid.yamat47.me/sitemap.xml` there. A Domain property of `yamat47.me`, verified by a TXT record in infra-yamat47, covers this site and the others; the Analytics tag cannot verify the site, because the script adds it and the HTML does not hold it. To check on the deployed site: that `/robots.txt` and `/sitemap.xml` answer through the relay, that the source of `/` holds the page's text, and that `/playbooks` answers with `X-Robots-Tag: noindex`. The page is in English only, so a search in Japanese finds it by the name at most until the Japanese version exists
