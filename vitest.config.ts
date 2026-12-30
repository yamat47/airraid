import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // The migrations are read here, in Node, and applied inside workerd by the setup file.
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "drizzle/migrations"));

  return {
    plugins: [
      // The tests run inside workerd with the bindings from cloudflare.config.ts, against local D1 and R2.
      cloudflareTest({
        config: true,
        miniflare: {
          // Fixed values so that a .dev.vars on the machine does not change what the tests see. Google is
          // never called: the tests seed sessions directly (src/worker/test-support/users.ts).
          bindings: {
            TEST_MIGRATIONS: migrations,
            BETTER_AUTH_URL: "https://airraid.test",
            BETTER_AUTH_SECRET: "a-secret-for-the-tests-only",
            GOOGLE_CLIENT_ID: "test",
            GOOGLE_CLIENT_SECRET: "test",
            // The operators of src/worker/admin.test.ts, one for each state an operator's
            // account is tested in.
            ADMIN_EMAILS:
              "operator@example.com, Unverified-Operator@example.com,guessing-operator@example.com",
            ADMIN_PASSWORD: "a-passphrase-for-the-tests",
          },
        },
      }),
    ],
    test: {
      include: ["src/worker/**/*.test.ts", "src/shared/**/*.test.ts"],
      setupFiles: ["./src/worker/test-support/apply-migrations.ts"],
    },
  };
});
