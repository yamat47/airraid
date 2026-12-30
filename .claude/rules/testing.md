---
description: Test conventions. The Worker and the shared code are tested with Vitest inside workerd against local D1 and R2; the screens are covered by one Playwright flow; React components are not unit tested.
paths:
  - "src/**/*.test.ts"
  - "src/worker/test-support/**"
  - "vitest.config.ts"
  - "e2e/**"
  - "playwright.config.ts"
---

# Test conventions

Tests attach to the behavior a client of the API sees, not to the parts of the implementation. This lets the internal boundaries change without rewriting the tests.

## Worker tests

Verify the API by sending requests to the Worker running in workerd through `@cloudflare/vitest-plugin`.

- Put them in `src/worker/<feature>.test.ts`, one file per feature (`api` for health and unknown paths, `events` for the record of a playbook and who saved a play last, `members`, `playbooks`, `plays`, `profile`, `public-address`, `publishing`, `tags`, `templates`, `view-links`), not one per source file
- Send requests with `SELF.fetch` from `cloudflare:test`. It goes through the whole Worker, so routing, authorization, and the response shape are covered in one place
- Read and seed data through `env.DB` and `env.SNAPSHOTS` from `cloudflare:test`. Storage is isolated per test file, not per test: what one test writes to D1 or R2 is there for the later tests of the same file, and nothing is rolled back between them. So every test seeds its own users and playbooks and scopes its assertions by their ids (`where playbook_id = ?`, a `list` under the playbook's prefix), never by what a whole table or the whole bucket holds. Tests do not clean up after themselves
- Assert on the status, the JSON body typed with the shapes in `src/shared/`, and the rows the request left behind. Do not import handlers, middleware, or Drizzle queries from the tests
- The scheduled handler has no request to send. Call `scheduled` on the default export of `src/worker/index.ts` with `createScheduledController` from `cloudflare:test`, and assert on the rows it left behind
- `authorize` and the pure functions in `src/shared/` can have unit tests next to the source when their contract can be stated as a table (the roles table of PRD 3.4, the optimistic locking rule). Do not re-verify through unit tests what a request-level test already covers

## What is not tested here

- React components are not unit tested. They are adapters around the API and the library (`docs/design.md`, "Testing"); the Playwright flow covers the screens
- Do not verify appearance with tests. Look at the page (`make up`)
- There is no coverage gate

## The Playwright flow

- One flow, `e2e/playbook.spec.ts`: a coach builds and publishes a playbook, a player opens it on a phone and on paper. A new screen or step joins that flow; a second spec is not added for it
- Sign in with `signInAs` from `e2e/support/session.ts`, which seeds the user and the session into local D1. The flow never writes `.dev.vars`
- The diagram is a canvas the library creates without a role or a label, so the flow finds it by the library's class (`canvas.playmaker-canvas`). It is the one locator that is by neither
- Locate by role and by label, wait with web-first assertions (`await expect(locator).toBeVisible()`), and match text with an anchored expression where another text on the page contains it
- What the API answers is the Worker tests' to check. The flow checks that the screens join up

## Style

- Vitest runs `src/worker/**/*.test.ts` and `src/shared/**/*.test.ts` inside workerd. Do not use globals; import `describe` `it` `expect` `vi` from `vitest`
- Name `describe` after the route or the feature (`GET /api/health`), and name `it` according to the `writing-conventions` skill
  (for example, `it("answers 409 with the current row when the version is stale")`)
- One `it` verifies one behavior. Separate the arrange, act, and assert stages with blank lines, and do not write comments such as `// Arrange`
- Do not write which coverage branch a test exercises in its name or comments. Write the behavior
- Create spies with `vi.fn()` and verify them with `toHaveBeenCalledOnce` or `toHaveBeenCalledExactlyOnceWith`.
  Do not monkey-patch or replace modules (`vi.mock`). The Worker makes no outbound request today: Google is never called, because the tests seed sessions
- Put parts shared by multiple tests in `src/worker/test-support/`. It is type-checked with the tests (`tsconfig.worker-test.json`) and excluded from the Worker build

## Running

- `make test` (all tests), `make test FILE=src/worker/api.test.ts` (one file), `make e2e` (the flow)
- `make typecheck` writes `.cloudflare/types/index.d.ts`, which infers `Env` from `cloudflare.config.ts`, so a binding added there reaches the tests' `Env`
