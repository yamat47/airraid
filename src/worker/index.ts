import { app } from "./app";
import { createDb } from "./db";
import { removeExpiredDeletedPlays } from "./plays";

export default {
  fetch: app.fetch,
  // Once a day (the scheduled trigger in cloudflare.config.ts): the plays that were deleted longer
  // ago than they can be restored are removed for good.
  async scheduled(controller, env) {
    await removeExpiredDeletedPlays(createDb(env.DB), controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>;
