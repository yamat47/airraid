# Airraid

A web application for American football coaches. A coach gathers play diagrams into a playbook, works on it
with other coaches, and hands it to players as a link or a PDF. The diagrams are drawn with
[`@yamat47/playmaker`](https://github.com/yamat47/playmaker); this repository owns everything around them:
accounts, persistence, playbooks, sharing, and printing.

It runs on Cloudflare as one Worker (Hono for the API, the React build as static assets) with D1 and R2.
The requirements are in `docs/prd.md` and the design in `docs/design.md`.

## Development

Only Docker is needed on the host. Every command goes through `make`; `make help` lists the targets.

```sh
make setup   # build the image and install dependencies
make up      # dev server at http://localhost:5175 (the Worker runs inside Vite, with local D1 and R2)
make check   # typecheck, lint, tests, build, deploy dry run; CI also runs make e2e
```

Sign-in with Google needs a `.dev.vars` next to `cloudflare.config.ts`: copy `.dev.vars.example`, generate
`BETTER_AUTH_SECRET` with `openssl rand -base64 32`, and paste the client id and secret of a Google OAuth web client
whose redirect URIs include `http://localhost:5175/api/auth/callback/google`. The file is gitignored.

## Deploy

A push to `main` deploys the Worker to https://airraid.yamat47.workers.dev through `.github/workflows/deploy.yml`:
the migrations are applied to the production D1 database, then `cf deploy` uploads the Worker and the client build.
The workflow runs in the GitHub environment `deploy`, which holds the Cloudflare API token; the account id is a repository
variable. Nothing is deployed from a development machine.

Before the first deploy, once and by hand:

1. The D1 database `airraid` and the R2 bucket `airraid-snapshots` exist (declared in infra-yamat47)
2. The three secrets are set on the Worker; each command asks for the value. `BETTER_AUTH_URL` is a text binding in
   `cloudflare.config.ts`, not a secret

   ```sh
   pnpm exec cf workers secrets update BETTER_AUTH_SECRET --worker airraid --type secret_text     # openssl rand -base64 32
   pnpm exec cf workers secrets update GOOGLE_CLIENT_ID --worker airraid --type secret_text
   pnpm exec cf workers secrets update GOOGLE_CLIENT_SECRET --worker airraid --type secret_text
   ```

3. The Google OAuth client lists `https://airraid.yamat47.workers.dev/api/auth/callback/google` among its redirect URIs,
   and the consent screen points at `/`, `/privacy`, and `/terms` on the same host

The development commands and the layout are described for contributors and agents in `CLAUDE.md`.
