import { applyD1Migrations, env } from "cloudflare:test";

// Runs once per test file, before the tests. The storage is isolated per test on top of this state.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
