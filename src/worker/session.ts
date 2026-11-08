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
  c.set("user", result.user);
  await next();
});
