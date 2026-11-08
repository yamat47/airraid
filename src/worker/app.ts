import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ApiErrorResponse } from "../shared/api";
import { api } from "./api";
import { viewRoutes } from "./view";

export const app = new Hono<{ Bindings: Env }>();

app.route("/api", api);

// The data routes of the view page (view.ts) go first; every other path under /v/ gets the view
// entry (v.html), which reads the token from the URL.
app.route("/v", viewRoutes);
app.get("/v/*", (c) => c.env.ASSETS.fetch(new Request(new URL("/v.html", c.req.url), c.req.raw)));

// Only /api/* and /v/* reach the Worker (run_worker_first in wrangler.jsonc) and /v/* always matches,
// so an unmatched request is an API request and gets the API's error shape. A sub-application's own
// notFound handler is not used by Hono once it is mounted with route().
app.notFound((c) => c.json<ApiErrorResponse>({ error: "not_found" }, 404));

// The handlers throw apiError (an HTTPException whose message is the error code) for the answers
// they do not build themselves. Anything else is a bug, logged for observability and hidden from the client.
app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json<ApiErrorResponse>({ error: error.message }, error.status);
  }
  console.error(error);
  return c.json<ApiErrorResponse>({ error: "internal_error" }, 500);
});
