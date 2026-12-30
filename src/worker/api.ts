import { Hono } from "hono";
import type { HealthResponse } from "../shared/api";
import { adminRoutes } from "./admin";
import { getAuth } from "./auth";
import { joinRoutes } from "./members";
import { deletedPlaybookRoutes, playbookRoutes } from "./playbooks";
import { deletedPlayRoutes, playRoutes } from "./plays";
import { profileRoutes } from "./profile";
import { withVisitorAddress } from "./public-address";
import { tagRoutes } from "./tags";
import { templateRoutes } from "./templates";

// The JSON API, mounted at /api by app.ts.
export const api = new Hono<{ Bindings: Env }>();

api.get("/health", (c) => c.json<HealthResponse>({ status: "ok" }));

// Better Auth owns everything under AUTH_BASE_PATH (/api/auth): the Google redirect, its callback,
// the session endpoints the React client calls, and sign-out.
api.on(["GET", "POST"], "/auth/*", (c) => getAuth(c.env).handler(withVisitorAddress(c.req.raw)));

api.route("/me", profileRoutes);
api.route("/playbooks", playbookRoutes);
api.route("/deleted-playbooks", deletedPlaybookRoutes);
api.route("/plays", playRoutes);
api.route("/deleted-plays", deletedPlayRoutes);
api.route("/tags", tagRoutes);
api.route("/templates", templateRoutes);
api.route("/join", joinRoutes);
api.route("/admin", adminRoutes);
