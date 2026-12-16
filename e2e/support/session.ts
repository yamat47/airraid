import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { BrowserContext } from "@playwright/test";
import { makeSignature } from "better-auth/crypto";

// Sign-in with Google cannot run in CI, so the flow writes a user and a session straight into local
// D1, the way the Worker tests do (src/worker/test-support/users.ts), and gives the browser the
// cookie Better Auth would have set. The secret and the URL come from the same .dev.vars the dev
// server reads, since the cookie is signed with that secret and named after that URL's scheme.

type DevVars = {
  readonly BETTER_AUTH_URL: string;
  readonly BETTER_AUTH_SECRET: string;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function readDevVars(): DevVars {
  let text: string;
  try {
    text = readFileSync(".dev.vars", "utf8");
  } catch {
    throw new Error(
      "The flow needs a .dev.vars next to wrangler.jsonc (make e2e copies e2e/dev.vars)",
    );
  }
  const vars = new Map(
    text
      .split("\n")
      .filter((line) => line !== "" && !line.startsWith("#"))
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()] as const;
      }),
  );
  const url = vars.get("BETTER_AUTH_URL");
  const secret = vars.get("BETTER_AUTH_SECRET");
  if (url === undefined || secret === undefined || secret === "") {
    throw new Error(".dev.vars needs BETTER_AUTH_URL and BETTER_AUTH_SECRET");
  }
  return { BETTER_AUTH_URL: url, BETTER_AUTH_SECRET: secret };
}

// wrangler reads the same .wrangler/state the dev server persists to, so the rows are there for the
// next request. The values are UUIDs and a name this file chose; nothing user-typed is interpolated.
function executeLocalD1(sql: string): void {
  execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", "--local", "--command", sql], {
    stdio: ["ignore", "ignore", "inherit"],
  });
}

/** Signs the context in as a new user named `name`. */
export async function signInAs(context: BrowserContext, name: string): Promise<void> {
  const { BETTER_AUTH_URL, BETTER_AUTH_SECRET } = readDevVars();
  const userId = crypto.randomUUID();
  const token = crypto.randomUUID();
  const now = Date.now();

  executeLocalD1(
    [
      `insert into user (id, name, email, email_verified, created_at, updated_at) values ('${userId}', '${name}', '${userId}@example.com', 1, ${now}, ${now});`,
      `insert into session (id, expires_at, token, created_at, updated_at, user_id) values ('${crypto.randomUUID()}', ${now + ONE_DAY_MS}, '${token}', ${now}, ${now}, '${userId}');`,
    ].join(" "),
  );

  const signature = await makeSignature(token, BETTER_AUTH_SECRET);
  const isSecure = BETTER_AUTH_URL.startsWith("https://");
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
