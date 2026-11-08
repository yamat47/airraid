import { env } from "cloudflare:test";
import { makeSignature } from "better-auth/crypto";

export type TestUser = {
  readonly id: string;
  readonly name: string;
  /** The Cookie header a browser sends after this user signed in. */
  readonly cookie: string;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Inserts a user and a session straight into Better Auth's tables, so no test needs Google. The cookie
// is the session token signed the way Better Auth signs it (`<token>.<HMAC-SHA256 of the token>`), under
// the __Secure- name that an https BETTER_AUTH_URL selects.
export async function signInUser(name: string): Promise<TestUser> {
  const id = crypto.randomUUID();
  const token = crypto.randomUUID();
  const now = Date.now();

  await env.DB.batch([
    env.DB.prepare(
      "insert into user (id, name, email, email_verified, created_at, updated_at) values (?, ?, ?, 1, ?, ?)",
    ).bind(id, name, `${id}@example.com`, now, now),
    env.DB.prepare(
      "insert into session (id, expires_at, token, created_at, updated_at, user_id) values (?, ?, ?, ?, ?, ?)",
    ).bind(crypto.randomUUID(), now + ONE_DAY_MS, token, now, now, id),
  ]);
  const signature = await makeSignature(token, env.BETTER_AUTH_SECRET);

  return { id, name, cookie: `__Secure-better-auth.session_token=${token}.${signature}` };
}
