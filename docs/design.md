# Airraid design

This document describes the shape of the code and why it is that way. The requirements are in `docs/prd.md`.

## Stack

Everything runs on Cloudflare except Google sign-in.

| Role | Choice | Notes |
|---|---|---|
| Serving and API | One Worker with Hono. The React build is served as static assets of the same Worker | One configuration (`cloudflare.config.ts`) deploys both |
| Database | D1 with Drizzle ORM | Users, playbooks, plays, memberships, view links, snapshots |
| Images | R2 | Diagram images of published snapshots. The bucket is private |
| Authentication | Better Auth with the Google provider, sessions in D1 through its Drizzle adapter | Mounted at `/api/auth/*`. No email provider exists on Cloudflare, so there is no magic link |
| Front end | React with Vite, two entries | The editor entry and the view entry. Only the editor entry loads `@yamat47/playmaker` |

An account-less design was considered first: encrypted blobs in a store that cannot read them, with the keys in URL fragments. It was dropped because the author's own list of playbooks would have lived in the browser, and co-editing needed a server anyway. With a server in place, accounts are the ordinary way to answer "whose playbooks are these".

Pages was not chosen for the front end. A Worker with static assets is one deployable and one configuration, and the API lives next to the pages it serves.

## Repository layout

| Path | Contents |
|---|---|
| `src/web/` | React application. `editor/` and `view/` are the two entries; the print layout is a screen of the view entry |
| `src/worker/` | Hono application: routes, authorization, D1 and R2 access |
| `src/shared/` | Types and validation shared by both: the API payloads with their Zod schemas, the roles table |
| `drizzle/` | Schema and migrations |
| `docker/`, `Makefile` | Development image and the entry point for every command, as in the library repository |
| `docs/` | Requirements, design, in-progress plans |

Development runs through `make` and Docker, as in the library repository. The Cloudflare Vite plugin runs the Worker inside the Vite dev server with local D1 and R2 (workerd, the runtime of production), so the only external service during development is Google sign-in, which needs an OAuth client for `localhost`. The same plugin builds the Worker and the client bundle into `.cloudflare/output`, with the configuration it resolved next to them, and `cf deploy --prebuilt` uploads that directory. `cf` is Cloudflare's CLI, which the types, the migrations, and the deploy go through: version 2 of the plugin reads `cloudflare.config.ts` and no Wrangler configuration, and Wrangler cannot deploy what it builds.

The Worker tests run inside that runtime too, through `@cloudflare/vitest-plugin` (the successor of `@cloudflare/vitest-pool-workers`).

### Configuration

`BETTER_AUTH_URL` is a text binding in `cloudflare.config.ts`: it is the origin Better Auth builds the Google redirect URI from, so it is also where sign-in completes. In production it is `https://airraid.yamat47.workers.dev`. The Worker stays on workers.dev because the `yamat47.me` zone is on Route 53 and a custom domain is a separate decision (infra-yamat47); moving it changes this value, the redirect URI of the Google client, and the URLs on the consent screen together. The secrets (`BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) are declared there as secrets, without a value: they are set once on the Worker (`cf workers secrets update <NAME>`), a deploy keeps them and refuses to upload when one is not set, and `make up` reads them from `.dev.vars` (gitignored, copied from `.dev.vars.example`). Locally the Worker gets only the bindings the configuration declares, and a value from `.dev.vars` only for one declared as a secret. So in Vite's development mode the configuration declares `BETTER_AUTH_URL` as a secret too, and the dev server runs on the origin `.dev.vars` names; every other mode gets the production value. The `Env` type is inferred from the configuration, the secrets included (`cf workers types`). The Google client needs `<BETTER_AUTH_URL>/api/auth/callback/google` among its redirect URIs for every origin it serves. The D1 database and the R2 bucket named in `cloudflare.config.ts` are created by infra-yamat47; the deploy binds them.

## Routes

| Route | Entry | Contents |
|---|---|---|
| `/` | editor | Landing page: what Airraid does, the sign-in button, links to the legal pages. A signed-in user is redirected to `/playbooks` |
| `/privacy`, `/terms` | editor | The privacy policy and the terms of use, static text dated at the top. The operator's name, the contact address, and the court of venue are constants in `src/web/editor/legal/operator.ts` |
| `/playbooks` | editor | The user's playbooks (owned and joined), and "New playbook". Requires sign-in |
| `/playbooks/<id>` | editor | The editor page |
| `/join/<token>` | editor | Invite link. Sign in, then join as editor and go to the playbook. It sits outside `RequireSession`, which would send a signed-out user to `/` and lose the token; the page shows the sign-in button itself with the same path as `callbackURL` |
| `/v/<token>` | view | The view page. Password prompt first when the link has one |
| `/v/<token>/print` | view | The print layout |
| any other path | editor | "There is no page at this address", with a link to `/`. The Worker serves the editor entry for every path outside `/api` and `/v`, so an unknown address is the router's to answer |
| `/api/*` | worker | JSON API |
| `/v/<token>/snapshot.json` | worker | The current snapshot for the view page: title, notes, play ids, and the version of each image, no image keys |
| `/v/<token>/img/<play id>?v=<version>` | worker | Diagram image of the current snapshot |
| `/v/<token>/unlock` | worker | `POST { password }`; a correct password sets the unlock cookie |

The landing page and the application are kept on different routes so that `/` can grow without sharing a screen with the playbook list. `/` reads the session through Better Auth's React client and sends a signed-in user to `/playbooks`; the pages that need a session sit under one layout route (`RequireSession`) that renders nothing until the session is known, then the header with the user's name and sign-out, or a redirect to `/`. When the request for the session fails, it says so and asks for a reload: a failed request does not mean the user is signed out, and the redirect would drop the address they came for.

The view entry is separate so that a phone downloads neither React Router's editor routes nor the library. The two entries share the design tokens and nothing else.

## API

| Method and path | Action | Answer |
|---|---|---|
| `GET /api/health` | | `{ status: "ok" }`, without a session. The compose healthcheck and Playwright's `webServer` wait for it |
| `GET /api/playbooks` | | The caller's playbooks with their role, most recently updated first |
| `POST /api/playbooks` | | 201 with the playbook; the caller becomes its owner |
| `GET /api/playbooks/<id>` | `view-playbook` | The playbook, the caller's role, and the plays in position order |
| `PATCH /api/playbooks/<id>` | `rename-playbook` | Takes `{ title }` and answers the playbook with the new title |
| `DELETE /api/playbooks/<id>` | `delete-playbook` | 204; the published images are deleted from R2, then the foreign keys cascade to the plays, memberships, links, and snapshots |
| `POST /api/playbooks/<id>/plays` | `edit-plays` | 201 with the play, placed after the last one at version 1 |
| `PUT /api/playbooks/<id>/play-order` | `edit-plays` | The plays in the new order. The ids have to be exactly the playbook's plays, so a stale list cannot drop a play another editor added |
| `PATCH /api/plays/<id>` | `edit-plays` | The play at the next version, or 409 with the current row (see Editing) |
| `DELETE /api/plays/<id>` | `edit-plays` | 204 |
| `GET /api/playbooks/<id>/members` | `view-playbook` | The members with name, email, and role, the owner first and then the editors as they joined |
| `DELETE /api/playbooks/<id>/members/<user id>` | `manage-members` | 204. The owner's own row answers 400 `owner_not_removable`: a playbook always has its owner, and there is no handover |
| `GET /api/playbooks/<id>/invite-link` | `manage-members` | The active invite link (its token) or `null` |
| `POST /api/playbooks/<id>/invite-link` | `manage-members` | 201 with a new link, or 200 with the active one. At most one link is active per playbook |
| `DELETE /api/playbooks/<id>/invite-link` | `manage-members` | 204; the active link gets `revoked_at` |
| `GET /api/playbooks/<id>/view-link` | `manage-view-link` | The active view link (token and whether a password is set) or `null`. The password never comes back |
| `POST /api/playbooks/<id>/view-link` | `manage-view-link` | 201 with a new link, optionally with `password`, or 200 with the active one |
| `PATCH /api/playbooks/<id>/view-link` | `manage-view-link` | Sets the password, or clears it with `null`. The token stays. 404 without an active link |
| `POST /api/playbooks/<id>/view-link/regenerate` | `manage-view-link` | 201 with a new token under the same password; the previous row gets `revoked_at` in the same batch. 404 without an active link |
| `DELETE /api/playbooks/<id>/view-link` | `manage-view-link` | 204; the active link gets `revoked_at` |
| `GET /api/playbooks/<id>/publish-plan` | `publish` | The plays in order, each with the key its image has or will have and whether it must be rendered (see Publishing) |
| `PUT /api/playbooks/<id>/snapshot-images/<play id>?version=<n>` | `publish` | Takes a PNG body (`image/png`, the PNG signature, at most `SNAPSHOT_IMAGE_MAX_BYTES`), writes it to R2, answers its key. 409 `version_conflict` when `n` is not the play's current version, 415 `unsupported_media_type`, 413 `payload_too_large` |
| `POST /api/playbooks/<id>/snapshots` | `publish` | Takes the ordered items `{ playId, title, notes, version, imageKey }`, checks every key (see Publishing), replaces the snapshot. 201 with the summary |
| `GET /api/playbooks/<id>/snapshot` | `view-playbook` | The current snapshot's `publishedAt` and `{ playId, version }` per item, or `null`, for the "Unpublished changes" indicator |
| `POST /api/join/<token>` | | The caller becomes an editor of the playbook behind an active link: 201 with `{ playbookId, role }`, or 200 with the existing membership when the caller is already a member (the owner included). A revoked or unknown token is 404 |

Better Auth answers everything under `/api/auth/*` (the Google redirect and callback, the session endpoints its React client calls, sign-out).

Request bodies are parsed with the Zod schemas in `src/shared/api.ts`, and the payload types are derived from them, so the Worker and the editor read one definition. Every error answer is `{ error: <code> }` with a stable code: `unauthorized` (401: no session on the API, no unlock cookie on a view link that has a password), `not_found` (404), `forbidden` (403), `invalid_json` and `invalid_body` (400), `play_ids_mismatch` and `owner_not_removable` (400), `invalid_version`, `invalid_image_key`, and `unknown_image_key` (400, publishing), `unsupported_media_type` (415), `payload_too_large` (413), `version_conflict` (409; the PATCH adds the current `play` next to it, the image upload answers the code alone), `wrong_password` (401) and `too_many_attempts` (429) on the unlock route, `internal_error` (500). The handlers throw an `HTTPException` whose message is the code and `app.ts` shapes it; a handler that needs more than a code (the 409) builds the answer itself.

## Data

```
user, session, account, verification      (Better Auth)
playbooks     id, owner_id, title, created_at, updated_at
plays         id, playbook_id, position, title, notes, data (JSON), version, updated_at
memberships   playbook_id, user_id, role ('owner' | 'editor'), created_at
invite_links  id, playbook_id, token, revoked_at
view_links    id, playbook_id, token, password_hash, revoked_at
snapshots     id, playbook_id, published_at, items (JSON)
unlock_attempts  token, count, window_started_at
```

- Better Auth's tables are what its Drizzle generator writes for sqlite, with snake_case column names like the rest. `verification` holds one row per sign-in that is under way: Better Auth keeps the OAuth state there and deletes it at the callback, so an abandoned sign-in leaves its row until it expires
- Ids are UUIDs the Worker generates (Better Auth generates its own), and the timestamps of Airraid's tables are Unix milliseconds, so a row goes to the API as it is read
- `plays.data` is the `PlayData` the library emitted, stored as is. The library validates it on load (`restorePlayData`), so Airraid does not parse it beyond checking that it is JSON other than `null` and no longer than `PLAY_DATA_MAX_LENGTH` characters (a D1 row holds 2,000,000 bytes, and a play is a few kilobytes). Its TypeScript type is `unknown` for the same reason: the schema's JSON type carries an index signature that the library's `PlayData` interface does not satisfy, and nothing but the library reads the value. It is required: the editor has the library at hand when it creates a play (`migratePlayData({})` is the empty diagram), and the Worker has no notion of one
- `invite_links` has at most one row per playbook that is not revoked, like `view_links`. The token is a UUID, and the page builds the URL (`/join/<token>`) from it, so the Worker does not know the site's origin
- `plays.version` is a counter for optimistic locking (see Editing)
- `playbooks.updated_at` is what the playbook list sorts by and shows as "Updated". It moves on a rename and on every write to a play of the playbook (add, save, reorder, delete), in the batch of that write, or right after it for a save, which moves it only when the save applied. Publishing does not move it: nothing in the playbook changed
- `snapshots.items` is an ordered array of `{ playId, title, notes, version, imageKey }` (the schema is `SnapshotItem` in `src/shared/api.ts`). It is a copy, not a reference to `plays`, so deleting or editing a play after publishing does not change what viewers see. `version` is the play's version the image was rendered from; the publish plan compares it with the row. A playbook has one snapshot row: publishing deletes the previous row and inserts the new one in one batch, since a history is out of scope (PRD 5) and one row keeps "the current snapshot" a plain lookup. The playbook's title is not in the snapshot: the view page reads it from the `playbooks` row, so a rename by the owner reaches players without a publish. A title is a label on the playbook rather than a draft of its plays, and a typo in it should not wait for the next publish
- `view_links` has at most one row per playbook that is not revoked. A partial unique index on `playbook_id` where `revoked_at` is null keeps the rule here and in `invite_links`: a lookup before the insert cannot, since two creates at once both find nothing. The routes that create a link insert with `ON CONFLICT` on that index and answer the row that is there afterwards, their own (201) or the one that won (200). The token is 24 bytes from `crypto.getRandomValues` in base64url (32 characters), shorter in the URL than a UUID for more randomness. Regenerating revokes the current row and inserts a new one in one batch, so an old token cannot be reused and no moment has two active links
- `password_hash` is PBKDF2-HMAC-SHA-256 through WebCrypto, stored as `pbkdf2-sha256$<iterations>$<salt>$<hash>` with a 16-byte salt per link, both in base64url. The Worker runtime has no bcrypt or Argon2 without a dependency, and the password protects a share link, not an account. The count is 20,000, set by the Workers Free plan the Worker runs on: a request has 10 ms of CPU there, and one derivation at this count takes about 2.5 ms in workerd on a development machine (100,000 takes about 14 ms, OWASP's 600,000 about 90 ms; the measurements are in https://github.com/yamat47/airraid/pull/20). That is a weaker hash than an account password would get, and what it has to resist is narrower: the attempts on the unlock route are rate limited, so the count only matters to someone who already holds a copy of the database, and what they would learn is the password of a share link. The count travels in the string, so raising it on the paid plan leaves the old hashes verifiable; a link keeps the count it was hashed with until its password is set again
- `unlock_attempts` counts failed passwords per token: one row per token with the count inside the current window and when the window started. Rows of revoked tokens stay; they are a few bytes and nothing reads them

## Authorization

`requireSession` (`src/worker/session.ts`) runs before every route under `/api/playbooks` and `/api/plays`: it asks Better Auth for the session behind the cookie and answers 401 without one. Every handler then calls one function, `authorize(db, { userId, playbookId, action })` in `src/worker/authorize.ts`. It resolves the caller's membership role for the playbook with one query on `memberships`, decides with the pure `isRoleAllowed(role, action)` over the roles table in PRD 3.3 (`ROLES_ALLOWED` in `src/shared/roles.ts`), and returns the role or throws the answer: 404 when the caller is not a member, because whether the playbook exists is not theirs to learn, and 403 when their role lacks the action. There is no permission stored per user beyond the membership role. The editor reads the same table to hide the controls a role does not have.

`view-playbook` is one more action in the table, allowed to both roles. The PRD table leaves viewing implicit; listing it keeps reading a playbook on the same path as changing it.

The owner is also stored as a membership row with role `owner`, so listing a user's playbooks is one query on `memberships`.

`POST /api/join/<token>` is the one route under a session that does not call `authorize`: the caller is not a member yet, and the active invite link is the authorization. The PRD's "Invite link, remove members" row is the `manage-members` action; the member list is `view-playbook`, so the API lets an editor read who else is in the playbook. The screen shows the list in the owner's Share dialog only.

## Editing

### The editor page

`PlaybookEditor` (the route) loads `GET /api/playbooks/<id>` and hands the answer to `PlaybookWorkspace`, keyed by the playbook id, which owns the plays from then on: the list with the local edits, which play is loaded in the diagram, the notice line, and the saver. Under it, `PlaybookTitle` shows the title in the toolbar and lets the owner rename it in place, `PlayRail` lists the plays (add, rename inline, move up and down, delete with a confirm; the rename, move, and delete buttons belong to the selected play and sit under its title, so every other row is only a title to click), `PlayDiagram` holds the library, `PlayDetails` edits the title and the notes in a strip under the diagram, `SaveStatus` shows the saver's state, and `ShareDialog` is the owner's sharing dialog. The components under `src/web/editor/playbook/` are adapters: every change goes through one `updatePlay(playId, changes)` in the workspace, which updates the list and hands the change to `usePlaySaver`.

The page is two columns, the rail and the play, and the play is the diagram with the title and the notes under it. The library fits the field into the stage it is given, and the width is what runs out on a laptop: with the title and the notes in a third column the field was 504 px wide on a 1280 px screen, under a stage twice as tall as it needed. The diagram's height is computed in CSS (`.play-diagram` in `editor.css`) as the height at which the midfield window, 53 yards by 30, fills the stage at the width the column leaves, and capped so that the strip under it keeps four lines of notes. The library does not say how much room its toolbar and panel take, so those sizes are written there as constants next to the calculation; when the library changes them, the field gets a band at its sides or above it, and nothing breaks.

### Saving

The editor page holds one `Playmaker` instance. `onDidChange` delivers the `PlayData` after every committed edit. The page waits 800 ms after the last edit of a play (`SAVE_DEBOUNCE_MS`), then sends `PATCH /api/plays/<id>` with the data, the title, the notes, and `version`. The Worker updates the row only when `version` matches and increments it. On a mismatch it answers 409 with the current row.

Title and notes go through the same request so that there is one notion of "saved" on the screen. The indicator reads "Unsaved changes" while the pause runs, "Saving" while a request is out, then "Saved", "Saved after a conflict", or "Not saved" with a retry button. `usePlaySaver` keeps one pending save per play in a ref (the latest local copy, whether it is in flight, and the timer), not in React state: the timers and the answers outlive renders, and an answer that arrives after the page moved on must not touch state. Edits made while a request is out go with the next request on top of the version just written, and the saver remembers the version each play reached through its saves, so an edit made between a save's answer and the render that shows it is sent with that version rather than the one before it, which would have turned the edit into a conflict. A title cleared in the field is kept on the screen but not sent (the Worker rejects a blank one).

A failure is kept per play: "Not saved" stays while the last request of any play failed, whatever the plays saved since, and a save that goes through sends the failed ones again, since it shows the Worker can be reached. A request can also be written although its answer is lost. The next attempt then meets its own row as a 409, so the saver compares that row with what the failed requests carried and takes a match as saved, not as another editor's work.

Leaving the page sends what is still waiting, whether its pause is running or its last attempt failed. A navigation inside the application unmounts the workspace and the sends go through the same path as any save, so a conflict found on the way out still keeps the local copy (see Conflicts); only the status has nowhere to be shown. Closing or reloading the tab unmounts nothing, so the same runs on `pagehide` with `keepalive`, which lets the browser finish the request after the page is gone. The `beforeunload` prompt stays for what that cannot cover: a request that is already out, and a body over 64 KiB, which a browser refuses to keep alive.

### Conflicts

Co-editing in the PRD is different coaches on different plays at different times. Locking per play matches that: two editors on different plays never conflict, and two on the same play find out at the first save.

On 409, the page puts the other editor's row in place of the play (the diagram reloads it when it is the one shown) and adds the local copy, including edits made while the request was out, as a new play titled "<title> (copy)" right after it: `POST .../plays` appends it, then `PUT .../play-order` moves it. Nothing is lost and the two coaches sort it out by hand. A save that answers 404 found its play deleted by another editor, and the rule is the same: the local copy is kept as a new play titled "<title> (copy)" at the end of the list, and the page says so. A play this page deleted itself is the other case: the saver drops what was waiting for it and ignores an answer still on its way, so a late 409 does not bring the play back as a copy. Real-time merging was not built because it would need a CRDT representation of `PlayData`, which belongs in the library and is not needed for this job.

The list on the screen is the one loaded with the page. The page reads the playbook again in two cases: when `PUT .../play-order` answers `play_ids_mismatch` (another editor added or deleted a play since), and after a publish. A publish takes the Worker's rows, so it may have published another editor's saves, and the badge would otherwise compare the new snapshot with the page's older list and say "Unpublished changes" about what was just published. A read keeps the local copy of every play unless the Worker's row is ahead of it. There is no other refresh; the PRD's co-editing is coaches on different plays at different times, not a shared live list.

The order goes out one request at a time. A move made while a request is out waits and is sent with the latest order, because two requests that are out together can be applied in either order. A move the Worker does not take, other than for `play_ids_mismatch`, is undone on the screen, so the rail never shows an order a reload would not.

### Switching plays

Opening another play is a load, not an edit, as the library design states: the page calls `restorePlayData`, the form of `setPlayData` that takes the persisted value unchecked, since the stored `data` is typed `unknown`. Undo history is cleared on switch and `onChange` does not fire. The library instance is created in `useEffect`, held in a `useRef`, and disposed on unmount. It is not React state. The diagram reloads when the object it is given changes, and the workspace creates a new one only on a switch, after a conflict, and when a play is added or deleted, never on an edit, so an edit does not clear the undo history.

## Publishing

Publishing runs in the browser of the editor who presses the button (`PublishControls` in `src/web/editor/playbook/`).

1. `GET /api/playbooks/<id>/publish-plan` returns the plays in order with their rows. For each, `needsImage` says whether the current snapshot has no item for the play or an item whose `version` differs from the row, and `imageKey` is the key the image will have, or the one the snapshot already holds
2. For each play that needs an image, the browser renders the row's data (through `migratePlayData`) with the library's `renderPlayToPng` at a fixed width of 1600 px and sends the PNG to `PUT .../snapshot-images/<play id>?version=<n>`, which stores it in R2 and answers the key. The version names the row the browser rendered, and the Worker takes the image only when it is still the row's current version. Another editor may have saved between the plan and the upload; then the image is of a version nobody can publish, the upload answers 409, and the publish fails as a whole. The editor starts over from a fresh plan once, because the save that moved the version is most often the coach's own autosave landing while the images render, and reports a second 409 as a failed publish, as a stale `PATCH` is answered rather than merged. 409 rather than 400 because the request is well formed and only conflicts with the row as it stands
3. `POST /api/playbooks/<id>/snapshots` with the ordered items; unchanged plays carry the previous `imageKey`

The images are rendered from the rows the plan returns, not from the plays as the page holds them, so what is published is what is saved. An edit still waiting for its save goes out with the next publish, and the "Unpublished changes" badge comes back once that save answers.

The badge is `hasUnpublishedChanges` in `src/shared/publishing.ts`: on when nothing is published, when the number, order, or ids of the plays differ from the snapshot items, or when a play's version differs from its item's. The Worker uses the same function per play to fill `needsImage`.

Images are rendered in the browser because the library draws on a canvas. Rendering on the server would need headless Chromium. The Browser Rendering API can do that later if publishing from the API becomes necessary.

Images are stored under `snapshots/<playbook id>/<play id>/<version>.png`. The snapshot id cannot be in the key, since the images are uploaded before the snapshot exists. The version makes the key unique over time: a play's version only grows (PATCH increments it under the optimistic lock), so a new image never overwrites the one a published snapshot still points at, and uploading the same play and version again writes the same picture. The version check on the upload closes the other way in: an editor cannot rewrite the image of a version the play has moved past, which is the one a published snapshot can still point at. The snapshot route accepts an item only when its key is exactly the key of this playbook, that play, and that version, and `head` finds the object, so a snapshot never points outside the playbook or at an upload that failed.

Once the snapshot row is replaced, the route deletes the images that the previous snapshot used and the new one does not: the earlier versions of the plays saved since, and the images of the plays deleted since. It deletes by the previous snapshot's keys rather than by listing the prefix, because a list would also take the images another editor has uploaded for a publish still in flight. A failure of that delete is logged and the publish still answers 201, since the snapshot is already the new one. What this leaves behind is the image of a publish that failed before its snapshot, when the play is saved again before the next publish. Deleting the playbook removes everything under `snapshots/<playbook id>/`, those included, before the rows: the rows are what finds the images, so the other order could leave objects that nothing points at.

## The view page

The Worker answers three routes under `/v/<token>` without a session (`src/worker/view.ts`): `snapshot.json` (the title and the items' titles, notes, play ids, and versions, no image keys), `img/<play id>?v=<version>` (the image from R2), and `POST unlock`. Every one resolves the view link first. An unknown token and a revoked one both answer 404, so a revoked link reads as gone and a probe cannot tell a token that once worked from a random one. When the link has a password and the request carries no valid unlock cookie, the data routes answer 401: the page has to tell a locked link from a missing one to show the prompt, and a token that is known to exist is worth nothing without the password.

`POST /v/<token>/unlock` with `{ password }` verifies the PBKDF2 hash. A wrong password answers 401 `wrong_password`. Attempts are counted per token in `unlock_attempts`, a fixed window of 10 minutes and 10 failed attempts; the eleventh answers 429 `too_many_attempts` before the password is looked at. Every request claims its attempt with one statement before the hash is derived: an upsert that adds one while the window has room or is over, and changes nothing otherwise. A correct password gives its attempt back, so what stays counted is the failures. It is one statement because requests that arrive together would all read the same count if the count were read and then written back, and a burst of wrong passwords would cost one attempt. While a correct password is being checked it holds a place, so with nine failures counted a second request in those milliseconds answers 429. The table rather than an in-memory map was chosen because an isolate's memory is per machine and per lifetime, so a map would reset on every cold start and never be shared between points of presence. A correct password sets the cookie `view_unlock`: HttpOnly, Secure, SameSite=Lax, scoped to the path `/v/<token>`, for a year. Its value is an HMAC-SHA-256 with `BETTER_AUTH_SECRET` over the token, the link's row id, and the password hash, so it cannot be made up, it stops working when the link is regenerated (new row) or the password changes, and the Worker keeps no unlock state. A link without a password answers 204 to unlock and sets nothing.

### The view entry

`src/web/view/` has no router: `main.tsx` reads the token from the path and whether it ends in `/print`, and `ViewPage` does the rest. `useSnapshot` fetches `snapshot.json` and `ViewPage` switches on the answer: the password screen (`PasswordGate`) on 401, "This link is not available" on 404 with nothing more, since the Worker does not say whether the link ever existed, a reload hint when the request failed, a "nothing published yet" notice when the snapshot is `null`, and otherwise the overview or one play. The gate posts to `unlock` and, once the cookie is set, fetches the snapshot again. `api.ts` returns these outcomes as a union rather than throwing: a locked link and a missing one are screens, not failures.

The overview (`Overview`) is the title, the number of plays with the published date, a "PDF" link to the print layout, and a numbered grid of thumbnails. The plays are numbered because the coach ordered them and the table of contents on paper uses the same numbers. Each thumbnail is the `img` route at the item's version with `loading="lazy"` inside a frame that has the aspect ratio of the library's default field window (53 yards across, 30 deep), so the grid is laid out before the images arrive; a red-zone image is taller and sits letterboxed in the frame's white (`--color-surface`), which is the color the library draws the diagram's own margin in.

One play (`PlayScreen`) is the image at full width, the title and the note under it (`white-space: pre-line` keeps the coach's line breaks), a back control, and previous and next buttons. The open play lives in the URL hash, `/v/<token>#<play id>` (`playHash.ts`, a small store read through `useSyncExternalStore`). Opening a play from the overview pushes a history entry marked in `history.state`; previous and next replace the entry, so back from any play returns to the overview rather than retracing every swipe; closing calls `history.back()` when the entry is the one the page pushed and replaces the URL otherwise, so a copied `#<play id>` URL opens on that play and still has a way out. The overview is unmounted while a play is open, so the browser cannot bring its scroll position back: the page sets `history.scrollRestoration` to `manual`, opening a play writes `window.scrollY` into the overview's history entry, and the overview scrolls there when it mounts. The frames give the grid its height before the images load, so the position is right on the first paint. `replaceState` fires no `hashchange`, so the store notifies its subscribers itself. Swiping is Pointer Events on the play's body with `touch-action: pan-y pinch-zoom`, so the browser keeps vertical scrolling and the pinch, which is how a player zooms into a diagram: a release at least 48 px away horizontally and clearly more horizontal than vertical moves to the next or previous play. The swipe is one finger. A second finger cancels it, and while the page is pinched in (`visualViewport.scale` above 1) the body takes `touch-action: auto`, so the diagram pans in every direction and a sideways move is not a swipe. The diagram's `img` is keyed by the play: an image given a new `src` keeps showing the old picture until the new one has arrived, and the previous diagram would sit under the new title for as long as the download takes. The arrow keys and Escape do the same on a keyboard. A mouse drag is not a swipe: it selects the note. While a play is shown, the page requests the images of the previous and the next one, so a swipe lands on a diagram rather than an empty frame; a play opened from the overview usually has them from the thumbnails already, and a play opened from a copied URL does not. No gesture library: the one gesture is a dozen lines.

Images are served by the Worker rather than a public bucket so that the password applies to them too. The image route answers only the version the snapshot holds for the play and 404 for any other, so a URL names one picture for good and is served with `Cache-Control: private, max-age=31536000, immutable`: a phone downloads each diagram once, and a play published again has a new URL, where a URL without the version would keep showing the cached picture of the earlier publish under the new title. `snapshot.json` is `no-store`, so the page always learns the current versions.

A phone keeps the tab for days, and meanwhile the coach publishes again, sets a password, or revokes the link. So the page reads `snapshot.json` again when it comes back into view (`visibilitychange`, and `pageshow` for a page restored from the back/forward cache) and when a diagram fails to load, which is how a publish since the last read shows itself: the image route answers only the versions of the current snapshot. Such a read does not pass through the loading state, changes the screen only when the answer differs, and leaves the page as it is when the request fails. The page then shows what the answer calls for: the new plays, the password prompt, or "This link is not available".

### The print layout

`/v/<token>/print` is the same entry and the same data (`PrintLayout`); the unlock cookie is scoped to `/v/<token>` and so covers it. It is a cover with the title, the published date, and the table of contents, then one section per play with the number and the title across the top and the diagram beside the note. `@page { size: A4 landscape; margin: 12mm }` and `break-after: page` on every section make one page per play; on screen the same sections are previewed as landscape sheets, with a back link and a "Print / Save as PDF" button that calls `window.print()`, both hidden in print media. The images are not lazy here: every page has to be loaded when the dialog opens. The button counts the images that have loaded or failed and stays disabled, with the count as its label, until every one has: a dialog opened early prints the pages whose diagram has not arrived as blanks. The browser's own print command is not held back; the page cannot delay it. PDF generation is left to the browser.

## Library changes

One addition to the public API: `renderPlayToPng(data, options)`, which draws a `PlayData` to a PNG without a mounted instance. The existing `exportToPng` already draws on a fresh canvas; the only thing it borrows from the instance is the element it reads theme variables from, which becomes an option.

Nothing else. The view page does not load the library, so the library stays desktop only.

## Testing

- `src/worker/` and `src/shared/` run on vitest with `@cloudflare/vitest-plugin`, inside workerd against local D1 and R2 (the plugin binds the `SNAPSHOTS` bucket of `cloudflare.config.ts` to an in-memory R2, read and seeded through `env.SNAPSHOTS`). Authorization, optimistic locking, publishing, view link resolution, and the unlock route are tested here. The setup file applies the migrations from `drizzle/migrations`, and the tests seed users and sessions straight into Better Auth's tables and send the session cookie Better Auth would have set (`src/worker/test-support/users.ts`), so Google is never called
- One Playwright flow (`e2e/playbook.spec.ts`, run with `@playwright/test` through `make e2e`) covers the screens: a coach creates a playbook with two plays, renames one, publishes, creates the view link and later puts a password on it; a player in a second browser context that emulates a phone, without a session, opens the overview, a play, the previous one, a copied play URL, meets the password screen, and opens the print layout. It runs against the Vite dev server with local D1 and R2, started by Playwright's `webServer` after `cf d1 migrations apply --local`. Sign-in with Google cannot run in CI, so `e2e/support/session.ts` writes the user and session rows into local D1 with `cf d1 raw --local` and gives the browser the cookie Better Auth would have set, signed with the `BETTER_AUTH_SECRET` of `.dev.vars` (the dev server reads the same file, so the two agree). Where no `.dev.vars` exists, as in CI, Playwright passes the values of `e2e/dev.vars` to the dev server through its environment, where the plugin looks for a declared secret when there is no `.dev.vars`, and the flow signs with the same values (`e2e/support/dev-vars.ts`). The flow never writes `.dev.vars`: a copy of the e2e values there would be taken for the configuration of `make up`, and with the container's port in `BETTER_AUTH_URL` sign-in on the host fails with `redirect_uri_mismatch`. `@playwright/test` is pinned exactly, as the library pins `playwright`, because the Chromium baked into the development image has to match it; CI installs the browser for the pinned version with the toolkit's `setup-playwright-chromium` and keeps it in the cache
- React components are not unit tested. They are adapters around the API and the library

## Deployment

`ci.yml` runs on a push to `main` and on every pull request: typecheck, lint, the Worker tests, the build, and `cf deploy --prebuilt --dry-run` in one job, the Playwright flow in a second job so a browser failure is read on its own, and the workflow linters in a third. The dry run reads the Worker the build wrote and validates its configuration without credentials, so a broken `cloudflare.config.ts` fails before it reaches `main`.

`deploy.yml` runs on a push to `main`, and by hand through `workflow_dispatch`. It repeats typecheck, lint, and the Worker tests, builds, and runs the dry run, all without the Cloudflare token: a build that fails stops the run with production untouched, and nothing the build runs is next to the credential. Then come the two steps that carry the token: the migrations with `cf d1 migrations apply` (`pnpm run db:migrate:remote`), and `cf deploy --prebuilt` (`pnpm run deploy`), which uploads what was built and builds nothing itself. Without a terminal `cf deploy` does not ask before it overwrites: it stops when the Worker was last changed from the dashboard in a way the upload would undo, or through the API, and the run fails with the current Worker still serving. The migrations go first so the new Worker never meets an old schema, which means a migration has to be one the running Worker tolerates for the seconds between the two steps (additive, in practice). A migration that fails stops the run before the deploy, so the current Worker keeps serving; the migration files applied before the failing one stay applied (D1 applies them one file at a time), and the fix is a new migration forward, not a rollback. When the migrations succeed and the deploy fails, the current Worker keeps serving on the new schema, which the additive rule allows, and running the workflow again repairs it: the migrations are applied, so that step does nothing. A re-run of the failed run deploys that run's commit, so it is only right while no newer push has deployed; after one, start the workflow on `main` by hand. One rollout runs at a time and a running one is never cancelled (`concurrency` without `cancel-in-progress`), so a second push waits for the first to land. A third push while the second still waits replaces it; the newer commit contains the older, so nothing is skipped. CI is the other way round: every commit on `main` is a concurrency group of its own, so each merge gets its result however fast the merges follow each other.

The job runs in the GitHub environment `deploy`, which only `main` may use (infra-github), and the job itself is skipped on any other ref, so a run started by hand from a branch does nothing. The Cloudflare API token is a secret of that environment, created by the owner by hand, and the account id a repository variable declared by infra-github, so a pull request that edits a workflow cannot reach the token. The deploy does not wait for the CI run of the same commit: `workflow_run` would turn the deploy into a privileged workflow keyed on another workflow's name, and the checks it would wait for are short, so they are run again in the job that deploys. What CI adds beyond them is the Playwright flow, which gates the merge rather than the deploy.

Before the first deploy the owner creates the D1 database and the R2 bucket (infra-yamat47), puts the Cloudflare API token into the `deploy` environment, and sets the three secrets with `cf workers secrets update` (see Configuration). Nothing in a development session talks to the account.

## What Airraid does not have

- Copies of plays or playbooks, forks, tags, a playbook-wide library (PRD 5)
- Email. Invitations are links, sign-in is Google
- A snapshot history. The latest snapshot is the only one viewers can reach
- Offline support on the view page
- Server-side rendering of diagrams
