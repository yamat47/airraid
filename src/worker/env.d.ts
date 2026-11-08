// The secrets reach the Worker through `wrangler secret` in production and .dev.vars locally, so
// `wrangler types` writes them into worker-configuration.d.ts only on a machine that has a .dev.vars.
// Declaring them here gives Env the same shape everywhere, including CI. BETTER_AUTH_URL is a var in
// wrangler.jsonc and is generated as usual. Both the global Env (the Hono bindings) and Cloudflare.Env
// (what cloudflare:test exposes as `env`) extend the generated base, so both get the secrets.
interface SecretBindings {
  BETTER_AUTH_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
}

declare namespace Cloudflare {
  interface Env extends SecretBindings {}
}

interface Env extends SecretBindings {}
