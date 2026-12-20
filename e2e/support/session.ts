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
// next request. The values are UUIDs and the name the spec passes, which goes into the statement as
// it is and so must not hold a quote; nothing user-typed is interpolated.
function executeLocalD1(sql: string): void {
  execFileSync("pnpm", ["run", "--silent", "db:query:local", "--sql", sql], {
    stdio: ["ignore", "ignore", "inherit"],
  });
}

/**
 * Signs the context in as a new user named `name`, as Google leaves one after the first sign-in:
 * without a user ID, so the flow meets the welcome screen.
 */
export async function signInAs(context: BrowserContext, name: string): Promise<void> {
  const { url, secret } = readAuthVars();
  const userId = crypto.randomUUID();
  const token = crypto.randomUUID();
  const now = Date.now();

  executeLocalD1(
    [
      `insert into user (id, name, email, email_verified, created_at, updated_at) values ('${userId}', '${name}', '${userId}@example.com', 1, ${now}, ${now});`,
      `insert into session (id, expires_at, token, created_at, updated_at, user_id) values ('${crypto.randomUUID()}', ${now + ONE_DAY_MS}, '${token}', ${now}, ${now}, '${userId}');`,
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
