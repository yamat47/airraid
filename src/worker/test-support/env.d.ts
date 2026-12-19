// cloudflare:test exposes the bindings of cloudflare.config.ts as `env` typed with Cloudflare.Env; this adds the
// migrations that vitest.config.ts hands to the setup file.
declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}
