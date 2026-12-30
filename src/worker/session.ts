import { createMiddleware } from "hono/factory";
import type { ApiErrorResponse } from "../shared/api";
import { getAuth, type SessionUser } from "./auth";

// The Hono environment of the routes behind requireSession: the handler reads the caller from `user`.
export type SignedInEnv = {
  Bindings: Env;
  Variables: { user: SessionUser };
};

export const requireSession = createMiddleware<SignedInEnv>(async (c, next) => {
  const result = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (result === null) return c.json<ApiErrorResponse>({ error: "unauthorized" }, 401);
  // A suspended account signs in and reaches nothing, its own profile and its deletion included:
  // an account that could delete itself would be back with the next sign-in, without the
  // suspension. The pages read the suspension from the session and show what to do.
  if (result.user.suspendedAt != null) {
    return c.json<ApiErrorResponse>({ error: "account_suspended" }, 403);
  }
  c.set("user", result.user);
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
