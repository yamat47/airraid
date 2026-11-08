import { Hono } from "hono";
import type { HealthResponse } from "../shared/api";

// The JSON API, mounted at /api by app.ts. Better Auth mounts its handler at /api/auth/* in Phase 2;
// it goes in here before the routes that need a session.
export const api = new Hono<{ Bindings: Env }>();

api.get("/health", (c) => c.json<HealthResponse>({ status: "ok" }));
