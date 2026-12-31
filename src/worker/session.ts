import { createMiddleware } from "hono/factory";
import type { ApiErrorResponse } from "../shared/api";
import type { SessionUser } from "./auth";

/** The caller of the request, or null when nobody is signed in. */
export type ReadSession = () => Promise<SessionUser | null>;

/**
 * The bindings the routes behind a session read: the database and the bucket of the published
 * images, and nothing else of the Worker. The sample runs the same routes in the page over its
 * own two (src/sample/api.ts), so a route that reads another binding does not compile until the
 * binding is named here and the sample has one to give.
 */
export type StorageBindings = Pick<Env, "DB" | "SNAPSHOTS">;

// The Hono environment of an application the routes are mounted in. The routes do not know where
// a session comes from: the application says so by setting `readSession` before they run (api.ts
// reads Better Auth's cookie). A route mounted without it fails on the missing function, so
// nothing is served to a caller nobody looked up.
export type SessionSourceEnv = {
  Bindings: StorageBindings;
  Variables: { readSession: ReadSession };
};

// The Hono environment of the routes behind requireSession: the handler reads the caller from `user`.
export type SignedInEnv = {
  Bindings: StorageBindings;
  Variables: SessionSourceEnv["Variables"] & { user: SessionUser };
};

export const requireSession = createMiddleware<SignedInEnv>(async (c, next) => {
  const user = await c.var.readSession();
  if (user === null) return c.json<ApiErrorResponse>({ error: "unauthorized" }, 401);
  // A suspended account signs in and reaches nothing, its own profile and its deletion included:
  // an account that could delete itself would be back with the next sign-in, without the
  // suspension. The pages read the suspension from the session and show what to do.
  if (user.suspendedAt != null) {
    return c.json<ApiErrorResponse>({ error: "account_suspended" }, 403);
  }
  c.set("user", user);
  await next();
});

// Everything but the profile itself waits for the user ID: a coach without one would turn up in a
// member list with no name to tell them by. The pages ask for it right after the first sign-in, so
// this answers only a request that went around them.
export const requireProfile = createMiddleware<SignedInEnv>(async (c, next) => {
  if (c.var.user.handle == null) {
    return c.json<ApiErrorResponse>({ error: "profile_required" }, 403);
  }
  await next();
});
