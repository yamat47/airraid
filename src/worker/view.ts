import { and, eq, isNull } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { playbooks, viewLinks } from "../../drizzle/schema";
import { type ApiErrorResponse, UnlockViewRequest, type ViewSnapshotResponse } from "../shared/api";
import { createDb, type Db } from "./db";
import { isSameText, signHmac } from "./hmac";
import { verifyPassword } from "./password";
import { findCurrentSnapshot, serveSnapshotImage, toPublished } from "./publishing";
import { apiError, parseJsonBody } from "./request";
import { claimUnlockAttempt, releaseUnlockAttempt } from "./unlock-attempts";

// /v/<token>/...: what the view page fetches, without a session ("The view page" in docs/design.md).
// The token is the authorization, and the unlock cookie stands in for the password after the first
// prompt. Mounted at /v by app.ts, above the handler that serves the view entry.
export const viewRoutes = new Hono<{ Bindings: Env }>();

const UNLOCK_COOKIE = "view_unlock";
const UNLOCK_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;

type ActiveViewLink = {
  readonly id: string;
  readonly playbookId: string;
  readonly token: string;
  readonly passwordHash: string | null;
};

// An unknown token and a revoked one both answer 404, so a revoked link reads as gone and a probe
// cannot tell a token that once worked from a random one. So does the link of a deleted playbook,
// which works again if the owner restores the playbook, and the link of a suspended one, which
// works again when the operator lifts the suspension.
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
      and(
        eq(viewLinks.token, token),
        isNull(viewLinks.revokedAt),
        isNull(playbooks.deletedAt),
        isNull(playbooks.suspendedAt),
      ),
    );
  if (link === undefined) throw apiError(404, "not_found");
  return link;
}

// The cookie value is an HMAC over the link row and its password hash, so it cannot be made up,
// it stops working when the link is regenerated (new row) or the password changes, and the Worker
// keeps no unlock state. The path keeps it to this token.
function unlockCookieValue(link: ActiveViewLink, secret: string): Promise<string> {
  return signHmac(secret, [link.token, link.id, link.passwordHash ?? ""].join("\n"));
}

// 401 when the link has a password and the request carries no cookie for it. The page needs to
// tell a locked link from a missing one to show the prompt, and a token that is known to exist is
// worth nothing without the password.
async function requireUnlocked(c: Context<{ Bindings: Env }>, link: ActiveViewLink) {
  if (link.passwordHash === null) return;
  const expected = await unlockCookieValue(link, c.env.BETTER_AUTH_SECRET);
  if (!isSameText(getCookie(c, UNLOCK_COOKIE) ?? "", expected)) {
    throw apiError(401, "unauthorized");
  }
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
