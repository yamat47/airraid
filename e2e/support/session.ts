import { execFileSync } from "node:child_process";
import type { BrowserContext } from "@playwright/test";
import { makeSignature } from "better-auth/crypto";
import { loadDevVars } from "./dev-vars";

// Sign-in with Google cannot run in CI, so the flow writes a user and a session straight into local
// D1, the way the Worker tests do (src/worker/test-support/users.ts), and gives the browser the
// cookie Better Auth would have set. The secret and the URL are the ones the dev server runs with
// (dev-vars.ts), since the cookie is signed with that secret and named after that URL's scheme.

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function readAuthVars(): { readonly url: string; readonly secret: string } {
  const { BETTER_AUTH_URL: url, BETTER_AUTH_SECRET: secret } = loadDevVars().values;
  if (url === undefined || secret === undefined || secret === "") {
    throw new Error(
      "The flow needs BETTER_AUTH_URL and BETTER_AUTH_SECRET (e2e/support/dev-vars.ts)",
    );
  }
  return { url, secret };
}

// cf reads the same .cloudflare/state the dev server persists to, so the rows are there for the
// next request. The values are UUIDs, and the name and the address the spec passes, which go into
// the statement as they are and so must not hold a quote; nothing user-typed is interpolated.
function executeLocalD1(sql: string): void {
  execFileSync("pnpm", ["run", "--silent", "db:query:local", "--sql", sql], {
    stdio: ["ignore", "ignore", "inherit"],
  });
}

/** The operator of the dev server: an address of its ADMIN_EMAILS and the passphrase. */
export function readOperatorVars(): { readonly email: string; readonly passphrase: string } {
  const { ADMIN_EMAILS: emails = "", ADMIN_PASSWORD: passphrase = "" } = loadDevVars().values;
  const email = emails.split(/[\s,]+/).find((address) => address !== "");
  if (email === undefined || passphrase === "") {
    throw new Error("The flow needs ADMIN_EMAILS and ADMIN_PASSWORD (.dev.vars.example)");
  }
  return { email, passphrase };
}

/**
 * Signs the context in as a user named `name`, as Google leaves one after the first sign-in:
 * without a user ID, so the flow meets the welcome screen. With `email` the user is the one who
 * has that address, made now or by an earlier run: local D1 keeps its rows, and an address is one
 * user's. With `handle` the user has that user ID and no agreement to the terms, as an account
 * from before the agreement was asked for.
 */
export async function signInAs(
  context: BrowserContext,
  name: string,
  { email, handle }: { readonly email?: string; readonly handle?: string } = {},
): Promise<void> {
  const { url, secret } = readAuthVars();
  const userId = crypto.randomUUID();
  const address = email ?? `${userId}@example.com`;
  const token = crypto.randomUUID();
  const now = Date.now();

  executeLocalD1(
    [
      `insert into user (id, name, email, email_verified, handle, created_at, updated_at) values ('${userId}', '${name}', '${address}', 1, ${handle === undefined ? "null" : `'${handle}'`}, ${now}, ${now}) on conflict (email) do nothing;`,
      `insert into session (id, expires_at, token, created_at, updated_at, user_id) select '${crypto.randomUUID()}', ${now + ONE_DAY_MS}, '${token}', ${now}, ${now}, id from user where email = '${address}';`,
    ].join(" "),
  );

  const signature = await makeSignature(token, secret);
  const isSecure = url.startsWith("https://");
  await context.addCookies([
    {
      name: `${isSecure ? "__Secure-" : ""}better-auth.session_token`,
      value: `${token}.${signature}`,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: isSecure,
      sameSite: "Lax",
    },
  ]);
}
