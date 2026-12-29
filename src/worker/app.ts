import { honoMiddleware } from "@sentry/cloudflare";
import { Hono, type MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { type ApiErrorResponse, isApiErrorCode } from "../shared/api";
import { api } from "./api";
import { redirectToPublicAddress } from "./public-address";
import { viewRoutes } from "./view";

export const app = new Hono<{ Bindings: Env }>();

// Names a trace after its route and reports what a handler throws, except the 4xx answers. It goes
// first, so that it is around every other handler ("Monitoring" in docs/design.md).
// The cast is for the SDK's own copy of Hono's types, which exactOptionalPropertyTypes rejects.
app.use(honoMiddleware(app) as MiddlewareHandler);

app.route("/api", api);

// The data routes of the view page (view.ts) go first; every other path under /v/ gets the view
// entry (v.html), which reads the token from the URL.
app.route("/v", viewRoutes);
app.get("/v/*", redirectToPublicAddress, (c) =>
  c.env.ASSETS.fetch(new Request(new URL("/v.html", c.req.url), c.req.raw)),
);

// Every other page is the editor's: the build answers with index.html and React Router reads the
// path. An unknown path under /api stays an API request.
app.all("/api/*", (c) => c.notFound());
app.get("*", redirectToPublicAddress, (c) => c.env.ASSETS.fetch(c.req.raw));

// What is left is an API request and gets the API's error shape. A sub-application's own notFound
// handler is not used by Hono once it is mounted with route().
app.notFound((c) => c.json<ApiErrorResponse>({ error: "not_found" }, 404));

// The handlers throw apiError (an HTTPException whose message is the error code) for the answers
// they do not build themselves. Anything else is a bug, logged for
// observability, reported by the middleware above, and hidden from the client.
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
