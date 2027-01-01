import { honoMiddleware } from "@sentry/cloudflare";
import { getSessionCookie } from "better-auth/cookies";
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

// The landing page is the editor entry with the page already in it (landing.html), which the build
// writes for readers that run no script ("The landing page" in docs/design.md). The dev server has
// no such file and answers with index.html, as it does for every path it does not know.
app.get("/", redirectToPublicAddress, (c) => {
  // A browser that holds a session cookie is sent on to the playbooks once the script has asked
  // who is signed in. It gets the empty entry: the landing page drawn before the script runs would
  // stand there until then. The cookie is not verified, since nothing is served for it.
  const entry = getSessionCookie(c.req.raw) === null ? "/landing.html" : "/index.html";
  return c.env.ASSETS.fetch(new Request(new URL(entry, c.req.url), c.req.raw));
});

// The pages of the editor entry that are the same for everyone who opens them.
const PUBLIC_PAGES: ReadonlySet<string> = new Set(["/privacy", "/terms"]);

// Every other page is the editor's: the build answers with index.html and React Router reads the
// path. An unknown path under /api stays an API request.
app.all("/api/*", (c) => c.notFound());
app.get("*", redirectToPublicAddress, async (c) => {
  const page = await c.env.ASSETS.fetch(c.req.raw);
  if (PUBLIC_PAGES.has(new URL(c.req.url).pathname)) return page;

  // What is left is behind the sign-in, an invite link, or an address with no page, and each is
  // answered with the same HTML and a 200. A search engine that found one would list it under
  // the landing page's description, so it is told to leave them out.
  const unlisted = new Response(page.body, page);
  unlisted.headers.set("X-Robots-Tag", "noindex");
  return unlisted;
});

// What is left is an API request and gets the API's error shape. A sub-application's own notFound
// handler is not used by Hono once it is mounted with route().
app.notFound(answerNotFound);

// What a handler throws is logged for observability, reported by the middleware above, and
// answered in the API's error shape.
app.onError(answerError);
