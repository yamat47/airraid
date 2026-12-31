import { Hono } from "hono";
import type { HealthResponse } from "../shared/api";
import { adminRoutes } from "./admin";
import { getAuth } from "./auth";
import { joinRoutes } from "./members";
import { playbookApi } from "./playbook-api";
import { profileRoutes } from "./profile";
import { withVisitorAddress } from "./public-address";
import type { ReadSession } from "./session";

// The JSON API, mounted at /api by app.ts.
export const api = new Hono<{ Bindings: Env; Variables: { readSession: ReadSession } }>();

// The caller of a request to the Worker is whoever Better Auth's session cookie names. It is
// looked up when a route asks (requireSession), not here, so a route that needs no session costs
// no query.
api.use(async (c, next) => {
  c.set("readSession", async () => {
    const result = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
    return result?.user ?? null;
  });
  await next();
});

api.get("/health", (c) => c.json<HealthResponse>({ status: "ok" }));

// Better Auth owns everything under AUTH_BASE_PATH (/api/auth): the Google redirect, its callback,
// the session endpoints the React client calls, and sign-out.
api.on(["GET", "POST"], "/auth/*", (c) => getAuth(c.env).handler(withVisitorAddress(c.req.raw)));

api.route("/me", profileRoutes);
api.route("/", playbookApi);
api.route("/join", joinRoutes);
api.route("/admin", adminRoutes);
