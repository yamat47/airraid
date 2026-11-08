// cloudflare:test exposes the bindings of wrangler.jsonc as `env`; this gives them the generated Env type.
declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {}
}
