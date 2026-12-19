import { applyD1Migrations, env } from "cloudflare:test";

// Runs once per test file, before the tests. The storage is isolated per file, not per test: what
// one test writes is there for the later tests of the same file (.claude/rules/testing.md).
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
