# Airraid design

This document describes the shape of the code and why it is that way. The requirements are in `docs/prd.md`.

## Stack

Everything runs on Cloudflare except Google sign-in.

| Role | Choice | Notes |
|---|---|---|
| Serving and API | One Worker with Hono. The React build is served as static assets of the same Worker | One `wrangler` configuration deploys both |
| Database | D1 with Drizzle ORM | Users, playbooks, plays, memberships, view links, snapshots |
| Images | R2 | Diagram images of published snapshots. The bucket is private |
| Authentication | Better Auth with the Google provider, sessions in D1 through its Drizzle adapter | Mounted at `/api/auth/*`. No email provider exists on Cloudflare, so there is no magic link |
| Front end | React with Vite, two entries | The editor entry and the view entry. Only the editor entry loads `@yamat47/playmaker` |

An account-less design was considered first: encrypted blobs in a store that cannot read them, with the keys in URL fragments. It was dropped because the author's own list of playbooks would have lived in the browser, and co-editing needed a server anyway. With a server in place, accounts are the ordinary way to answer "whose playbooks are these".

Pages was not chosen for the front end. A Worker with static assets is one deployable and one configuration, and the API lives next to the pages it serves.

## Repository layout

| Path | Contents |
|---|---|
| `src/web/` | React application. `editor/` and `view/` are the two entries, `print/` is the print layout of the view entry |
| `src/worker/` | Hono application: routes, authorization, D1 and R2 access |
| `src/shared/` | Types and validation shared by both: the API payloads with their Zod schemas, the roles table |
| `drizzle/` | Schema and migrations |
| `docker/`, `Makefile` | Development image and the entry point for every command, as in the library repository |
| `docs/` | Requirements, design, in-progress plans |

Development runs through `make` and Docker, as in the library repository. The Cloudflare Vite plugin runs the Worker inside the Vite dev server with local D1 and R2 (the same runtime as `wrangler dev`), so the only external service during development is Google sign-in, which needs an OAuth client for `localhost`. The same plugin builds the Worker next to the client bundle, and `wrangler deploy` reads the configuration the build wrote.

The Worker tests run inside that runtime too, through `@cloudflare/vitest-plugin` (the successor of `@cloudflare/vitest-pool-workers`).

### Configuration

`BETTER_AUTH_URL` is a var in `wrangler.jsonc`: it is the origin Better Auth builds the Google redirect URI from, so it is also where sign-in completes. The secrets (`BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) are set with `wrangler secret` in production and read from `.dev.vars` (gitignored, copied from `.dev.vars.example`) by `make up`. `wrangler types` only sees the secrets on a machine that has a `.dev.vars`, so `src/worker/env.d.ts` declares them on `Env` by hand. The Google client needs `<BETTER_AUTH_URL>/api/auth/callback/google` among its redirect URIs for every origin it serves.

## Routes

| Route | Entry | Contents |
|---|---|---|
| `/` | editor | Landing page. A signed-in user is redirected to `/playbooks` |
| `/playbooks` | editor | The user's playbooks (owned and joined), and "New playbook". Requires sign-in |
| `/playbooks/<id>` | editor | The editor page |
| `/join/<token>` | editor | Invite link. Sign in, then join as editor and go to the playbook. It sits outside `RequireSession`, which would send a signed-out user to `/` and lose the token; the page shows the sign-in button itself with the same path as `callbackURL` |
| `/v/<token>` | view | The view page. Password prompt first when the link has one |
| `/v/<token>/print` | view | The print layout |
| `/api/*` | worker | JSON API |
| `/v/<token>/img/<play id>` | worker | Diagram image of the current snapshot |

The landing page and the application are kept on different routes so that `/` can grow into a marketing page without sharing a screen with the playbook list. `/` reads the session through Better Auth's React client and sends a signed-in user to `/playbooks`; the pages that need a session sit under one layout route (`RequireSession`) that renders nothing until the session is known, then the header with the user's name and sign-out, or a redirect to `/`.

The view entry is separate so that a phone downloads neither React Router's editor routes nor the library. The two entries share the design tokens and nothing else.

## API

| Method and path | Action | Answer |
|---|---|---|
| `GET /api/playbooks` | | The caller's playbooks with their role, most recently updated first |
| `POST /api/playbooks` | | 201 with the playbook; the caller becomes its owner |
| `GET /api/playbooks/<id>` | `view-playbook` | The playbook, the caller's role, and the plays in position order |
| `DELETE /api/playbooks/<id>` | `delete-playbook` | 204; the foreign keys cascade to the plays, memberships, links, and snapshots |
| `POST /api/playbooks/<id>/plays` | `edit-plays` | 201 with the play, placed after the last one at version 1 |
| `PUT /api/playbooks/<id>/play-order` | `edit-plays` | The plays in the new order. The ids have to be exactly the playbook's plays, so a stale list cannot drop a play another editor added |
| `PATCH /api/plays/<id>` | `edit-plays` | The play at the next version, or 409 with the current row (see Editing) |
| `DELETE /api/plays/<id>` | `edit-plays` | 204 |
| `GET /api/playbooks/<id>/members` | `view-playbook` | The members with name, email, and role, the owner first and then the editors as they joined |
| `DELETE /api/playbooks/<id>/members/<user id>` | `manage-members` | 204. The owner's own row answers 400 `owner_not_removable`: a playbook always has its owner, and there is no handover |
| `GET /api/playbooks/<id>/invite-link` | `manage-members` | The active invite link (its token) or `null` |
| `POST /api/playbooks/<id>/invite-link` | `manage-members` | 201 with a new link, or 200 with the active one. At most one link is active per playbook |
| `DELETE /api/playbooks/<id>/invite-link` | `manage-members` | 204; the active link gets `revoked_at` |
| `POST /api/join/<token>` | | The caller becomes an editor of the playbook behind an active link: 201 with `{ playbookId, role }`, or 200 with the existing membership when the caller is already a member (the owner included). A revoked or unknown token is 404 |

Better Auth answers everything under `/api/auth/*` (the Google redirect and callback, the session endpoints its React client calls, sign-out).

Request bodies are parsed with the Zod schemas in `src/shared/api.ts`, and the payload types are derived from them, so the Worker and the editor read one definition. Every error answer is `{ error: <code> }` with a stable code: `unauthorized` (401, no session), `not_found` (404), `forbidden` (403), `invalid_json` and `invalid_body` (400), `play_ids_mismatch` and `owner_not_removable` (400), `version_conflict` (409, with the current `play` next to it), `internal_error` (500). The handlers throw an `HTTPException` whose message is the code and `app.ts` shapes it; a handler that needs more than a code (the 409) builds the answer itself.

## Data

```
user, session, account, verification      (Better Auth)
playbooks     id, owner_id, title, created_at, updated_at
plays         id, playbook_id, position, title, notes, data (JSON), version, updated_at
memberships   playbook_id, user_id, role ('owner' | 'editor'), created_at
invite_links  id, playbook_id, token, revoked_at
view_links    id, playbook_id, token, password_hash, revoked_at
snapshots     id, playbook_id, published_at, items (JSON)
```

- Better Auth's tables are what its Drizzle generator writes for sqlite, with snake_case column names like the rest. `verification` stays empty with Google as the only provider, but the adapter expects it
- Ids are UUIDs the Worker generates (Better Auth generates its own), and the timestamps of Airraid's tables are Unix milliseconds, so a row goes to the API as it is read
- `plays.data` is the `PlayData` the library emitted, stored as is. The library validates it on load (`restorePlayData`), so Airraid does not parse it beyond checking that it is JSON no longer than `PLAY_DATA_MAX_LENGTH` characters (a D1 row holds 2,000,000 bytes, and a play is a few kilobytes). Its TypeScript type is `unknown` for the same reason: the schema's JSON type carries an index signature that the library's `PlayData` interface does not satisfy, and nothing but the library reads the value. It is required: the editor has the library at hand when it creates a play (`migratePlayData({})` is the empty diagram), and the Worker has no notion of one
- `invite_links` has at most one row per playbook that is not revoked, like `view_links`. The token is a UUID, and the page builds the URL (`/join/<token>`) from it, so the Worker does not know the site's origin
- `plays.version` is a counter for optimistic locking (see Editing)
- `snapshots.items` is an ordered array of `{ playId, title, notes, imageKey }`. It is a copy, not a reference to `plays`, so deleting or editing a play after publishing does not change what viewers see. The latest row per playbook is the current snapshot
- `view_links` has at most one row per playbook that is not revoked. Regenerating revokes the current row and inserts a new one, so an old token cannot be reused
- `password_hash` is a PBKDF2 hash through WebCrypto. The Worker runtime has no bcrypt or Argon2 without a dependency, and the password protects a share link, not an account

## Authorization

`requireSession` (`src/worker/session.ts`) runs before every route under `/api/playbooks` and `/api/plays`: it asks Better Auth for the session behind the cookie and answers 401 without one. Every handler then calls one function, `authorize(db, { userId, playbookId, action })` in `src/worker/authorize.ts`. It resolves the caller's membership role for the playbook with one query on `memberships`, decides with the pure `isRoleAllowed(role, action)` over the roles table in PRD 3.3 (`ROLES_ALLOWED` in `src/shared/roles.ts`), and returns the role or throws the answer: 404 when the caller is not a member, because whether the playbook exists is not theirs to learn, and 403 when their role lacks the action. There is no permission stored per user beyond the membership role. The editor reads the same table to hide the controls a role does not have.

`view-playbook` is one more action in the table, allowed to both roles. The PRD table leaves viewing implicit; listing it keeps reading a playbook on the same path as changing it.

The owner is also stored as a membership row with role `owner`, so listing a user's playbooks is one query on `memberships`.

`POST /api/join/<token>` is the one route under a session that does not call `authorize`: the caller is not a member yet, and the active invite link is the authorization. The PRD's "Invite link, remove members" row is the `manage-members` action; the member list is `view-playbook`, so an editor sees who else is in the playbook.

## Editing

### The editor page

`PlaybookEditor` (the route) loads `GET /api/playbooks/<id>` and hands the answer to `PlaybookWorkspace`, keyed by the playbook id, which owns the plays from then on: the list with the local edits, which play is loaded in the diagram, the notice line, and the saver. Under it, `PlayRail` lists the plays (add, rename inline, move up and down, delete with a confirm), `PlayDiagram` holds the library, `PlayDetails` edits the title and the notes, `SaveStatus` shows the saver's state, and `ShareDialog` is the owner's sharing dialog. The components under `src/web/editor/playbook/` are adapters: every change goes through one `updatePlay(playId, changes)` in the workspace, which updates the list and hands the change to `usePlaySaver`.

### Saving

The editor page holds one `Playmaker` instance. `onDidChange` delivers the `PlayData` after every committed edit. The page waits 800 ms after the last edit of a play (`SAVE_DEBOUNCE_MS`), then sends `PATCH /api/plays/<id>` with the data, the title, the notes, and `version`. The Worker updates the row only when `version` matches and increments it. On a mismatch it answers 409 with the current row.

Title and notes go through the same request so that there is one notion of "saved" on the screen. The indicator reads "Unsaved changes" while the pause runs, "Saving" while a request is out, then "Saved", "Saved after a conflict", or "Not saved" with a retry button. `usePlaySaver` keeps one pending save per play in a ref (the latest local copy, whether it is in flight, and the timer), not in React state: the timers and the answers outlive renders, and an answer that arrives after the page moved on must not touch state. Edits made while a request is out go with the next request on top of the version just written, and the saver remembers the version each play reached through its saves, so an edit made between a save's answer and the render that shows it is sent with that version rather than the one before it, which would have turned the edit into a conflict. A title cleared in the field is kept on the screen but not sent (the Worker rejects a blank one), and leaving the page sends what is still waiting, whether its pause is running or its last attempt failed, without showing the outcome.

### Conflicts

Co-editing in the PRD is different coaches on different plays at different times. Locking per play matches that: two editors on different plays never conflict, and two on the same play find out at the first save.

On 409, the page puts the other editor's row in place of the play (the diagram reloads it when it is the one shown) and adds the local copy, including edits made while the request was out, as a new play titled "<title> (copy)" right after it: `POST .../plays` appends it, then `PUT .../play-order` moves it. Nothing is lost and the two coaches sort it out by hand. Real-time merging was not built because it would need a CRDT representation of `PlayData`, which belongs in the library and is not needed for this job.

The list on the screen is the one loaded with the page. When `PUT .../play-order` answers `play_ids_mismatch` (another editor added or deleted a play since), the page reads the playbook again and keeps the local copy of every play whose version has not moved. That is the only time the list is refreshed; the PRD's co-editing is coaches on different plays at different times, not a shared live list.

### Switching plays

Opening another play is a load, not an edit, as the library design states: the page calls `restorePlayData`, the form of `setPlayData` that takes the persisted value unchecked, since the stored `data` is typed `unknown`. Undo history is cleared on switch and `onChange` does not fire. The library instance is created in `useEffect`, held in a `useRef`, and disposed on unmount. It is not React state. The diagram reloads when the object it is given changes, and the workspace creates a new one only on a switch, after a conflict, and when a play is added or deleted, never on an edit, so an edit does not clear the undo history.

## Publishing

Publishing runs in the browser of the editor who presses the button.

1. `GET /api/playbooks/<id>/publish-plan` returns the plays whose `version` changed since the current snapshot, with upload URLs for their images
2. The browser renders each of those plays with the library's `renderPlayToPng` at a fixed width of 1600 px and uploads the PNGs
3. `POST /api/playbooks/<id>/snapshots` with the ordered items. Unchanged plays reuse the previous `imageKey`

Images are rendered in the browser because the library draws on a canvas. Rendering on the server would need headless Chromium. The Browser Rendering API can do that later if publishing from the API becomes necessary.

Images are stored under `snapshots/<snapshot id>/<play id>.png`. Keys of a reused image point at the older snapshot. Images of a revoked or superseded snapshot are not deleted in the first release.

## The view page

`/v/<token>` resolves the view link, checks that it is not revoked, and, when a password is set, shows the prompt. A correct password sets a cookie scoped to the token, so the viewer types it once per browser. Attempts are rate limited per token.

The page fetches the snapshot items and shows a grid of thumbnails with titles. Tapping one opens that play full width with the note under it. Swiping or the arrows move to the previous or next play. The current play id is in the URL hash, so the browser's back button and a copied URL land on the same play.

Images are served by the Worker at `/v/<token>/img/<play id>`, which repeats the token and cookie check before reading R2. A public bucket would bypass the password.

The print layout at `/v/<token>/print` is the same data with `@page` CSS: a cover page with the title and table of contents, then one landscape page per play. PDF generation is left to the browser.

## Library changes

One addition to the public API: `renderPlayToPng(data, options)`, which draws a `PlayData` to a PNG without a mounted instance. The existing `exportToPng` already draws on a fresh canvas; the only thing it borrows from the instance is the element it reads theme variables from, which becomes an option.

Nothing else. The view page does not load the library, so the library stays desktop only.

## Testing

- `src/worker/` and `src/shared/` run on vitest with `@cloudflare/vitest-plugin`, inside workerd against local D1 and R2. Authorization, optimistic locking, view link resolution, and the password prompt are tested here. The setup file applies the migrations from `drizzle/migrations`, and the tests seed users and sessions straight into Better Auth's tables and send the session cookie Better Auth would have set (`src/worker/test-support/users.ts`), so Google is never called
- One Playwright flow covers the screens: sign in, create a playbook, edit a play, publish, open the view link in a second context, open the print layout
- React components are not unit tested. They are adapters around the API and the library

## Deployment

GitHub Actions runs typecheck, lint, the Worker tests, the Playwright flow, and `wrangler deploy` on main. Migrations run with `wrangler d1 migrations apply` in the same job before the deploy.

## What Airraid does not have

- Copies of plays or playbooks, forks, tags, a playbook-wide library (PRD 5)
- Email. Invitations are links, sign-in is Google
- A snapshot history. The latest snapshot is the only one viewers can reach
- Offline support on the view page
- Server-side rendering of diagrams
