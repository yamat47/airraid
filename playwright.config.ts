import { defineConfig, devices } from "@playwright/test";
import { loadDevVars } from "./e2e/support/dev-vars";

// The port Vite listens on inside the container and in CI (docker/compose.yaml maps it to 5175 on
// the host). The flow runs against the dev server with local D1 and R2, started here when none is up.
const PORT = 5173;

// A machine's own .dev.vars reaches the dev server by itself. Without one, the e2e values go in
// through the environment: the Vite plugin takes the secrets cloudflare.config.ts declares from
// there when no .dev.vars exists, and binds nothing else of it.
const devVars = loadDevVars();
const serverEnv = devVars.isOwnFile ? {} : devVars.values;

// Playwright looks for the Chromium build of its own version. A cloud session ships one Chromium,
// which stops matching at the next bump of @playwright/test and cannot be replaced there, so the
// session names that executable in CHROMIUM_PATH (docker/cloud-session-setup.sh) and the flow runs
// on it. Unset, as in CI and the development image, Playwright finds its own.
const chromiumPath = process.env.CHROMIUM_PATH;
const launchOptions = chromiumPath === undefined ? {} : { executablePath: chromiumPath };

export default defineConfig({
  testDir: "e2e",
  // One flow against one local D1: a second worker would publish into the same database.
  workers: 1,
  // The flow is one test from the first sign-in to the deleted account, which takes most of
  // Playwright's 30 seconds on a developer's machine and more on a CI runner.
  timeout: 90_000,
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? "list" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The migrations go first: the dev server does not apply them, and a fresh checkout has no local D1.
    command: `pnpm run db:migrate:local && pnpm exec vite --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    env: serverEnv,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 120_000,
  },
});
