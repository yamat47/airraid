import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { playbooks, unlockAttempts, viewLinks } from "../../drizzle/schema";
import { type ApiErrorResponse, UnlockViewRequest, type ViewSnapshotResponse } from "../shared/api";
import { toBase64Url } from "./base64url";
import { createDb, type Db } from "./db";
import { verifyPassword } from "./password";
import { findCurrentSnapshot, serveSnapshotImage, toPublished } from "./publishing";
import { apiError, parseJsonBody } from "./request";

// /v/<token>/...: what the view page fetches, without a session ("The view page" in docs/design.md).
// The token is the authorization, and the unlock cookie stands in for the password after the first
// prompt. Mounted at /v by app.ts, above the handler that serves the view entry.
export const viewRoutes = new Hono<{ Bindings: Env }>();

const UNLOCK_COOKIE = "view_unlock";
const UNLOCK_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;
// Ten failed attempts per ten minutes per token, counted in a fixed window.
const UNLOCK_WINDOW_MS = 10 * 60 * 1000;
const UNLOCK_MAX_ATTEMPTS = 10;

type ActiveViewLink = {
  readonly id: string;
  readonly playbookId: string;
  readonly token: string;
  readonly passwordHash: string | null;
};

// An unknown token and a revoked one both answer 404, so a revoked link reads as gone and a probe
// cannot tell a token that once worked from a random one. So does the link of a deleted playbook,
// which works again if the owner restores the playbook.
async function requireActiveViewLink(db: Db, token: string): Promise<ActiveViewLink> {
  const [link] = await db
    .select({
      id: viewLinks.id,
      playbookId: viewLinks.playbookId,
      token: viewLinks.token,
      passwordHash: viewLinks.passwordHash,
    })
    .from(viewLinks)
    .innerJoin(playbooks, eq(viewLinks.playbookId, playbooks.id))
    .where(
      and(eq(viewLinks.token, token), isNull(viewLinks.revokedAt), isNull(playbooks.deletedAt)),
    );
  if (link === undefined) throw apiError(404, "not_found");
  return link;
}

// The cookie value is an HMAC over the link row and its password hash, so it cannot be made up,
// it stops working when the link is regenerated (new row) or the password changes, and the Worker
// keeps no unlock state. The path keeps it to this token.
async function unlockCookieValue(link: ActiveViewLink, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const message = [link.token, link.id, link.passwordHash ?? ""].join("\n");
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return toBase64Url(new Uint8Array(signature));
}

// 401 when the link has a password and the request carries no cookie for it. The page needs to
// tell a locked link from a missing one to show the prompt, and a token that is known to exist is
// worth nothing without the password.
async function requireUnlocked(c: Context<{ Bindings: Env }>, link: ActiveViewLink) {
  if (link.passwordHash === null) return;
  const encoder = new TextEncoder();
  const expected = encoder.encode(await unlockCookieValue(link, c.env.BETTER_AUTH_SECRET));
  const actual = encoder.encode(getCookie(c, UNLOCK_COOKIE) ?? "");
  // The lengths are compared as bytes, not characters: timingSafeEqual throws when they differ,
  // and a made-up value with multibyte characters has more bytes than characters.
  if (
    actual.byteLength !== expected.byteLength ||
    !crypto.subtle.timingSafeEqual(actual, expected)
  ) {
    throw apiError(401, "unauthorized");
  }
}

// Takes one of the window's attempts for this request, or answers false when none is left. It is
// one statement because requests that arrive together would all read the same count if the count
// were read and then written back: a burst of wrong passwords would cost a single attempt.
async function claimUnlockAttempt(db: Db, token: string): Promise<boolean> {
  const now = Date.now();
  const isWindowOver = sql`${now} - ${unlockAttempts.windowStartedAt} >= ${UNLOCK_WINDOW_MS}`;
  const claimed = await db
    .insert(unlockAttempts)
    .values({ token, count: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: unlockAttempts.token,
      set: {
        count: sql`case when ${isWindowOver} then 1 else ${unlockAttempts.count} + 1 end`,
        windowStartedAt: sql`case when ${isWindowOver} then ${now} else ${unlockAttempts.windowStartedAt} end`,
      },
      setWhere: sql`${isWindowOver} or ${unlockAttempts.count} < ${UNLOCK_MAX_ATTEMPTS}`,
    })
    .returning({ count: unlockAttempts.count });
  return claimed.length > 0;
}

// A right password is not an attempt at guessing, so it gives its place back.
async function releaseUnlockAttempt(db: Db, token: string): Promise<void> {
  await db
    .update(unlockAttempts)
    .set({ count: sql`${unlockAttempts.count} - 1` })
    .where(and(eq(unlockAttempts.token, token), gt(unlockAttempts.count, 0)));
}

viewRoutes.post("/:token/unlock", async (c) => {
  const db = createDb(c.env.DB);
  const link = await requireActiveViewLink(db, c.req.param("token"));
  const body = await parseJsonBody(c, UnlockViewRequest);
  if (link.passwordHash === null) return c.body(null, 204);

  // The attempt is claimed before the password is looked at, so the limit also holds for the
  // requests that are being checked at the same moment.
  if (!(await claimUnlockAttempt(db, link.token))) throw apiError(429, "too_many_attempts");
  if (!(await verifyPassword(body.password, link.passwordHash))) {
    return c.json<ApiErrorResponse>({ error: "wrong_password" }, 401);
  }
  await releaseUnlockAttempt(db, link.token);

  setCookie(c, UNLOCK_COOKIE, await unlockCookieValue(link, c.env.BETTER_AUTH_SECRET), {
    path: `/v/${link.token}`,
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    maxAge: UNLOCK_COOKIE_MAX_AGE_S,
  });
  return c.body(null, 204);
});

viewRoutes.get("/:token/snapshot.json", async (c) => {
  const db = createDb(c.env.DB);
  const link = await requireActiveViewLink(db, c.req.param("token"));
  await requireUnlocked(c, link);

  const [playbook, snapshot] = await Promise.all([
    db.query.playbooks.findFirst({
      columns: { title: true },
      where: eq(playbooks.id, link.playbookId),
    }),
    findCurrentSnapshot(db, link.playbookId),
  ]);
  if (playbook === undefined) throw apiError(404, "not_found");

  c.header("cache-control", "no-store");
  return c.json<ViewSnapshotResponse>({
    title: playbook.title,
    snapshot: snapshot === undefined ? null : toPublished(snapshot),
  });
});

// The image of a play in the current snapshot (serveSnapshotImage). Served by the Worker rather
// than a public bucket so that the password applies to the images too.
viewRoutes.get("/:token/img/:playId", async (c) => {
  const db = createDb(c.env.DB);
  const link = await requireActiveViewLink(db, c.req.param("token"));
  await requireUnlocked(c, link);

  return serveSnapshotImage(c.env, {
    playbookId: link.playbookId,
    playId: c.req.param("playId"),
    version: c.req.query("v"),
  });
});
