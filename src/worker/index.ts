import { withSentry } from "@sentry/cloudflare";
import { app } from "./app";
import { createDb } from "./db";
import { removeExpiredDeletedPlaybooks } from "./delete-playbook";
import { removeExpiredEvents } from "./events";
import { monitoringOptions } from "./monitoring";
import { removeExpiredDeletedPlays } from "./plays";

export default withSentry(monitoringOptions, {
  fetch: app.fetch,
  // Once a day (the scheduled trigger in cloudflare.config.ts): the plays and the playbooks that
  // were deleted longer ago than they can be restored are removed for good, and so are the events
  // that are older than a record keeps them.
  async scheduled(controller, env, _ctx) {
    const db = createDb(env.DB);
    await removeExpiredDeletedPlays(db, controller.scheduledTime);
    await removeExpiredDeletedPlaybooks(db, env.SNAPSHOTS, controller.scheduledTime);
    await removeExpiredEvents(db, controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>);
