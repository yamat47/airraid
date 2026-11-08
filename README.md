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
make check   # typecheck, lint, tests, build: the same as CI
```

Sign-in with Google needs a `.dev.vars` next to `wrangler.jsonc`: copy `.dev.vars.example`, generate
`BETTER_AUTH_SECRET` with `openssl rand -base64 32`, and paste the client id and secret of a Google OAuth web client
whose redirect URIs include `http://localhost:5175/api/auth/callback/google`. The file is gitignored. In production the
same three names are set with `wrangler secret put`, and `BETTER_AUTH_URL` is a var in `wrangler.jsonc`.

The development commands and the layout are described for contributors and agents in `CLAUDE.md`.
