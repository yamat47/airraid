import { bindings, defineConfig, triggers } from "cf/config";

// Worker configuration. One Worker serves the API (src/worker) and the React build as static
// assets, so this file describes the whole deployment. The Vite plugin reads it for the dev server
// and the build, the Vitest plugin for the Worker tests, and cf for the types and the deploy.
export default defineConfig(({ mode }) => ({
  worker: {
    name: "airraid",
    compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/worker/index.ts",
    assets: {
      // Every page goes through the Worker, which sends one opened at the workers.dev address to the
      // public one (src/worker/public-address.ts). The files of the build are served without it. An
      // unknown path falls back to index.html so React Router can resolve it.
      runWorkerFirst: [
        "/*",
        "!/assets/*",
        "!/favicon.svg",
        "!/apple-touch-icon.png",
        "!/og.png",
        "!/robots.txt",
        "!/sitemap.xml",
      ],
      notFoundHandling: "single-page-application",
      // With the default handling, a request for /v.html is redirected to /v. The Worker fetches /v.html
      // and /sample.html through the binding to serve the view and the sample entries, so the rewrite
      // is turned off.
      htmlHandling: "none",
    },
    observability: { enabled: true },
    // Left out, it follows workers.dev, and every version ever deployed answers under a URL of its
    // own with the production database and secrets, the ones from before a fix included.
    previewUrls: false,
    // 18:00 UTC, the small hours in Japan: the scheduled handler removes the deleted plays whose
    // 30 days are over (src/worker/index.ts).
    triggers: [triggers.scheduled({ schedule: "0 18 * * *" })],
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        name: "airraid",
        // The D1 database that infra-yamat47 declares. Local development creates its own database
        // under the same id. cf d1 takes the id and not the binding, so the db:* scripts in
        // package.json repeat it.
        id: "0f27f815-be67-4108-8c74-95815bb0faff",
      }),
      SNAPSHOTS: bindings.r2({ name: "airraid-snapshots" }),
      // The public address: where Better Auth lives, and so the origin of the Google redirect URI,
      // and where the pages of the workers.dev address redirect to. It is a CloudFront distribution
      // in infra-yamat47 that relays to workers.dev, so the Worker declares no domain of its own
      // and workers.dev has to stay on.
      // Only a secret takes its value from .dev.vars, so the dev server declares it as one to run
      // on the machine's own origin.
      BETTER_AUTH_URL:
        mode === "development" ? bindings.secret() : bindings.text("https://airraid.yamat47.me"),
      // Set on the deployed Worker with cf workers secrets, read from .dev.vars locally, never
      // written here.
      BETTER_AUTH_SECRET: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      // Who the operator is and the passphrase that opens the operator's pages (src/worker/admin.ts):
      // the email addresses of the operator's Google accounts, separated by commas, and at least
      // twelve characters. Secrets, because the repository is public and both are personal.
      ADMIN_EMAILS: bindings.secret(),
      ADMIN_PASSWORD: bindings.secret(),
    },
  },
}));
