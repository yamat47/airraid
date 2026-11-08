# Airraid design

This document describes the shape of the code and why it is that way. The requirements are in `docs/prd.md`.

## Stack

Everything runs on Cloudflare except Google sign-in.

| Role | Choice | Notes |
|---|---|---|
| Serving and API | One Worker with Hono. The React build is served as static assets of the same Worker | One `wrangler` configuration deploys both |
| Database | D1 with Drizzle ORM | Users, playbooks, plays, memberships, view links, snapshots |
| Images | R2 | Diagram images of published snapshots. The bucket is private |
| Authentication | Better Auth with the Google provider, sessions in D1 | No email provider exists on Cloudflare, so there is no magic link |
| Front end | React with Vite, two entries | The editor entry and the view entry. Only the editor entry loads `@yamat47/playmaker` |

An account-less design was considered first: encrypted blobs in a store that cannot read them, with the keys in URL fragments. It was dropped because the author's own list of playbooks would have lived in the browser, and co-editing needed a server anyway. With a server in place, accounts are the ordinary way to answer "whose playbooks are these".

Pages was not chosen for the front end. A Worker with static assets is one deployable and one configuration, and the API lives next to the pages it serves.

## Repository layout

| Path | Contents |
|---|---|
| `src/web/` | React application. `editor/` and `view/` are the two entries, `print/` is the print layout of the view entry |
| `src/worker/` | Hono application: routes, authorization, D1 and R2 access |
| `src/shared/` | Types and validation shared by both: API payloads, the roles table, snapshot item shape |
| `drizzle/` | Schema and migrations |
| `docker/`, `Makefile` | Development image and the entry point for every command, as in the library repository |
| `docs/` | Requirements, design, in-progress plans |

Development runs through `make` and Docker, as in the library repository. The Cloudflare Vite plugin runs the Worker inside the Vite dev server with local D1 and R2 (the same runtime as `wrangler dev`), so the only external service during development is Google sign-in, which needs an OAuth client for `localhost`. The same plugin builds the Worker next to the client bundle, and `wrangler deploy` reads the configuration the build wrote.

The Worker tests run inside that runtime too, through `@cloudflare/vitest-plugin` (the successor of `@cloudflare/vitest-pool-workers`).

## Routes

| Route | Entry | Contents |
|---|---|---|
| `/` | editor | Landing page. A signed-in user is redirected to `/playbooks` |
| `/playbooks` | editor | The user's playbooks (owned and joined), and "New playbook". Requires sign-in |
| `/playbooks/<id>` | editor | The editor page |
| `/join/<token>` | editor | Invite link. Sign in, then join as editor and go to the playbook |
| `/v/<token>` | view | The view page. Password prompt first when the link has one |
| `/v/<token>/print` | view | The print layout |
| `/api/*` | worker | JSON API |
| `/v/<token>/img/<play id>` | worker | Diagram image of the current snapshot |

The landing page and the application are kept on different routes so that `/` can grow into a marketing page without sharing a screen with the playbook list.

The view entry is separate so that a phone downloads neither React Router's editor routes nor the library. The two entries share the design tokens and nothing else.

## Data

```
user, session, account      (Better Auth)
playbooks     id, owner_id, title, created_at, updated_at
plays         id, playbook_id, position, title, notes, data (JSON), version, updated_at
memberships   playbook_id, user_id, role ('owner' | 'editor'), created_at
invite_links  id, playbook_id, token, revoked_at
view_links    id, playbook_id, token, password_hash, revoked_at
snapshots     id, playbook_id, published_at, items (JSON)
```

- `plays.data` is the `PlayData` the library emitted, stored as is. The library validates it on load (`restorePlayData`), so Airraid does not parse it beyond checking that it is JSON
- `plays.version` is a counter for optimistic locking (see Editing)
- `snapshots.items` is an ordered array of `{ playId, title, notes, imageKey }`. It is a copy, not a reference to `plays`, so deleting or editing a play after publishing does not change what viewers see. The latest row per playbook is the current snapshot
- `view_links` has at most one row per playbook that is not revoked. Regenerating revokes the current row and inserts a new one, so an old token cannot be reused
- `password_hash` is a PBKDF2 hash through WebCrypto. The Worker runtime has no bcrypt or Argon2 without a dependency, and the password protects a share link, not an account

## Authorization

Every API handler calls one function, `authorize(role, action)` in `src/worker/authorize.ts`, and the roles table in PRD 3.3 (`ROLES_ALLOWED` in `src/shared/roles.ts`) is the whole of its logic. The handler resolves the caller's membership role for the playbook first (`null` for a signed-in user who is not a member) and passes it in; the lookup is one query on `memberships` and the decision is a pure function. There is no permission stored per user beyond the membership role. The editor reads the same table to hide the controls a role does not have.

The owner is also stored as a membership row with role `owner`, so listing a user's playbooks is one query on `memberships`.

## Editing

### Saving

The editor page holds one `Playmaker` instance. `onDidChange` delivers the `PlayData` after every committed edit. The page debounces, then sends `PATCH /api/plays/<id>` with the data, the title, the notes, and `version`. The Worker updates the row only when `version` matches and increments it. On a mismatch it answers 409 with the current row.

Title and notes go through the same request so that there is one notion of "saved" on the screen.

### Conflicts

Co-editing in the PRD is different coaches on different plays at different times. Locking per play matches that: two editors on different plays never conflict, and two on the same play find out at the first save.

On 409, the page loads the other editor's version into the diagram and adds the local version as a new play titled "<title> (copy)" after it. Nothing is lost and the two coaches sort it out by hand. Real-time merging was not built because it would need a CRDT representation of `PlayData`, which belongs in the library and is not needed for this job.

### Switching plays

Opening another play is `setPlayData`, a load, not an edit, as the library design states. Undo history is cleared on switch. The library instance is created in `useEffect`, held in a `useRef`, and disposed on unmount. It is not React state.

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

- `src/worker/` and `src/shared/` run on vitest with `@cloudflare/vitest-plugin`, inside workerd against local D1 and R2. Authorization, optimistic locking, view link resolution, and the password prompt are tested here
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
