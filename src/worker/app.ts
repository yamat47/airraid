import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { type ApiErrorResponse, isApiErrorCode } from "../shared/api";
import { api } from "./api";
import { viewRoutes } from "./view";

export const app = new Hono<{ Bindings: Env }>();

app.route("/api", api);

// The data routes of the view page (view.ts) go first; every other path under /v/ gets the view
// entry (v.html), which reads the token from the URL.
app.route("/v", viewRoutes);
app.get("/v/*", (c) => c.env.ASSETS.fetch(new Request(new URL("/v.html", c.req.url), c.req.raw)));

// Only /api/* and /v/* reach the Worker (runWorkerFirst in cloudflare.config.ts) and /v/* always matches,
// so an unmatched request is an API request and gets the API's error shape. A sub-application's own
// notFound handler is not used by Hono once it is mounted with route().
app.notFound((c) => c.json<ApiErrorResponse>({ error: "not_found" }, 404));

// The handlers throw apiError (an HTTPException whose message is the error code) for the answers
// they do not build themselves. Anything else is a bug, logged for observability and hidden from the client.
app.onError((error, c) => {
  // An HTTPException that is not one of ours (Hono throws its own) keeps its status and gets no
  // code of its own: its message is a sentence, not part of the contract.
  if (error instanceof HTTPException) {
    const code = isApiErrorCode(error.message) ? error.message : "internal_error";
    return c.json<ApiErrorResponse>({ error: code }, error.status);
  }
  console.error(error);
  return c.json<ApiErrorResponse>({ error: "internal_error" }, 500);
});
