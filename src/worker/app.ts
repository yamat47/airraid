import { Hono } from "hono";
import type { ApiErrorResponse } from "../shared/api";
import { api } from "./api";

export const app = new Hono<{ Bindings: Env }>();

app.route("/api", api);

// The view page is its own entry (v.html), so it is served for every path under /v/. The image route
// /v/<token>/img/<play id> of Phase 4 goes above this handler.
app.get("/v/*", (c) => c.env.ASSETS.fetch(new Request(new URL("/v.html", c.req.url), c.req.raw)));

// Only /api/* and /v/* reach the Worker (run_worker_first in wrangler.jsonc) and /v/* always matches,
// so an unmatched request is an API request and gets the API's error shape. A sub-application's own
// notFound handler is not used by Hono once it is mounted with route().
app.notFound((c) => c.json<ApiErrorResponse>({ error: "not_found" }, 404));
