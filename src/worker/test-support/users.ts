import { env } from "cloudflare:test";
import { makeSignature } from "better-auth/crypto";
import { TERMS_VERSION } from "../../shared/terms";

export type TestUser = {
  readonly id: string;
  readonly name: string;
  /** The user ID the user chose, null for one who has not chosen it yet. */
  readonly handle: string | null;
  /** The Cookie header a browser sends after this user signed in. */
  readonly cookie: string;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

type SignInOptions = {
  readonly hasProfile?: boolean;
  /** The address Google gave. Omitted, one that no other user has. */
  readonly email?: string;
  readonly isEmailVerified?: boolean;
};

// The cookie is the session token signed the way Better Auth signs it (`<token>.<HMAC-SHA256 of the
// token>`), under the __Secure- name that an https BETTER_AUTH_URL selects.
async function createSession(userId: string): Promise<string> {
  const token = crypto.randomUUID();
  const now = Date.now();

  await env.DB.prepare(
    "insert into session (id, expires_at, token, created_at, updated_at, user_id) values (?, ?, ?, ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), now + ONE_DAY_MS, token, now, now, userId)
    .run();
  const signature = await makeSignature(token, env.BETTER_AUTH_SECRET);

  return `__Secure-better-auth.session_token=${token}.${signature}`;
}

// Inserts a user and a session straight into Better Auth's tables, so no test needs Google. The
// user has a user ID of their own and has agreed to the terms unless `hasProfile` is false, which
// is the state right after the first sign-in.
export async function signInUser(
  name: string,
  { hasProfile = true, email, isEmailVerified = true }: SignInOptions = {},
): Promise<TestUser> {
  const id = crypto.randomUUID();
  const handle = hasProfile ? `u-${id.slice(0, 13)}` : null;
  const now = Date.now();

  await env.DB.prepare(
    "insert into user (id, name, email, email_verified, handle, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(id, name, email ?? `${id}@example.com`, isEmailVerified ? 1 : 0, handle, now, now)
    .run();
  if (hasProfile) await agreeToTerms(id, TERMS_VERSION);

  return { id, name, handle, cookie: await createSession(id) };
}

/** Puts the user on record as having agreed to the terms of `version`. */
export async function agreeToTerms(userId: string, version: string): Promise<void> {
  await env.DB.prepare(
    "insert into terms_agreements (user_id, version, agreed_at) values (?, ?, ?)",
  )
    .bind(userId, version, Date.now())
    .run();
}

/** The same user in a second browser: another session of theirs. */
export async function signInAgain(user: TestUser): Promise<TestUser> {
  return { ...user, cookie: await createSession(user.id) };
}
