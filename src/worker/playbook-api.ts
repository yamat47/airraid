import { Hono } from "hono";
import { deletedPlaybookRoutes, playbookRoutes } from "./playbooks";
import { deletedPlayRoutes, playRoutes } from "./plays";
import type { SessionSourceEnv } from "./session";
import { tagRoutes } from "./tags";
import { templateRoutes } from "./templates";

// The routes of the playbooks and of what is in them: plays, tags and templates, and under a
// playbook its members, its links, publishing and its history. The Worker mounts them in its API
// (api.ts) and the sample mounts the same ones in the page (src/sample/api.ts), so a route that
// is added here is in both.
export const playbookApi = new Hono<SessionSourceEnv>();

playbookApi.route("/playbooks", playbookRoutes);
playbookApi.route("/deleted-playbooks", deletedPlaybookRoutes);
playbookApi.route("/plays", playRoutes);
playbookApi.route("/deleted-plays", deletedPlayRoutes);
playbookApi.route("/tags", tagRoutes);
playbookApi.route("/templates", templateRoutes);
