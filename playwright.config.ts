import { defineConfig, devices } from "@playwright/test";

// The port Vite listens on inside the container and in CI (docker/compose.yaml maps it to 5175 on
// the host). The flow runs against the dev server with local D1 and R2, started here when none is up.
const PORT = 5173;

export default defineConfig({
  testDir: "e2e",
  // One flow against one local D1: a second worker would publish into the same database.
  workers: 1,
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? "list" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The migrations go first: the dev server does not apply them, and a fresh checkout has no local D1.
    command: `pnpm run db:migrate:local && pnpm exec vite --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 120_000,
  },
});
