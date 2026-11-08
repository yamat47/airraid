import { Hono } from "hono";
import type { HealthResponse } from "../shared/api";
import { getAuth } from "./auth";

// The JSON API, mounted at /api by app.ts.
export const api = new Hono<{ Bindings: Env }>();

api.get("/health", (c) => c.json<HealthResponse>({ status: "ok" }));

// Better Auth owns everything under AUTH_BASE_PATH (/api/auth): the Google redirect, its callback,
// the session endpoints the React client calls, and sign-out.
api.on(["GET", "POST"], "/auth/*", (c) => getAuth(c.env).handler(c.req.raw));
