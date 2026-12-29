import { withSentry } from "@sentry/cloudflare";
import { app } from "./app";
import { createDb } from "./db";
import { monitoringOptions } from "./monitoring";
import { removeExpiredDeletedPlays } from "./plays";

export default withSentry(monitoringOptions, {
  fetch: app.fetch,
  // Once a day (the scheduled trigger in cloudflare.config.ts): the plays that were deleted longer
  // ago than they can be restored are removed for good.
  async scheduled(controller, env, _ctx) {
    await removeExpiredDeletedPlays(createDb(env.DB), controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>);
