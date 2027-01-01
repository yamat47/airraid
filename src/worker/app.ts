import { honoMiddleware } from "@sentry/cloudflare";
import { Hono, type MiddlewareHandler } from "hono";
import { api } from "./api";
import { playPageRoutes } from "./play-links";
import { redirectToPublicAddress } from "./public-address";
import { answerError, answerNotFound } from "./request";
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

// The page of a play link and what it reads (play-links.ts). The Worker answers the page itself
// too, since it writes the play into the entry's head. Nothing else is under /p.
app.route("/p", playPageRoutes);

// The sample is an entry of its own (sample.html), for /sample and every path under it.
app.get("/sample/*", redirectToPublicAddress, (c) =>
  c.env.ASSETS.fetch(new Request(new URL("/sample.html", c.req.url), c.req.raw)),
);

// Every other page is the editor's: the build answers with index.html and React Router reads the
// path. An unknown path under /api stays an API request.
app.all("/api/*", (c) => c.notFound());
app.get("*", redirectToPublicAddress, (c) => c.env.ASSETS.fetch(c.req.raw));

// What is left is an API request and gets the API's error shape. A sub-application's own notFound
// handler is not used by Hono once it is mounted with route().
app.notFound(answerNotFound);

// What a handler throws is logged for observability, reported by the middleware above, and
// answered in the API's error shape.
app.onError(answerError);
