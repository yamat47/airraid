import { and, eq, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { viewLinks } from "../../drizzle/schema";
import { CreateViewLinkRequest, UpdateViewLinkRequest, type ViewLinkResponse } from "../shared/api";
import { authorize } from "./authorize";
import { randomBytes, toBase64Url } from "./base64url";
import { createDb, type Db } from "./db";
import { hashPassword } from "./password";
import { apiError, parseJsonBody } from "./request";
import type { SignedInEnv } from "./session";

// /api/playbooks/<id>/view-link: the link viewers open (PRD 3.6). Owner only, like the invite link.
// Nested under playbookRoutes (playbooks.ts), whose requireSession covers these routes.
export const viewLinkRoutes = new Hono<SignedInEnv>();

// 24 random bytes, 32 characters in base64url. A UUID would do for guessing resistance too; this is
// shorter in the URL than its 36 characters and carries 192 random bits to its 122.
const TOKEN_BYTES = 24;

function newToken(): string {
  return toBase64Url(randomBytes(TOKEN_BYTES));
}

async function findActiveViewLink(db: Db, playbookId: string) {
  return db.query.viewLinks.findFirst({
    columns: { id: true, token: true, passwordHash: true },
    where: and(eq(viewLinks.playbookId, playbookId), isNull(viewLinks.revokedAt)),
  });
}

function toResponse(link: { token: string; passwordHash: string | null }): ViewLinkResponse {
  return { viewLink: { token: link.token, hasPassword: link.passwordHash !== null } };
}

export function revokeActiveViewLink(db: Db, playbookId: string) {
  return db
    .update(viewLinks)
    .set({ revokedAt: Date.now() })
    .where(and(eq(viewLinks.playbookId, playbookId), isNull(viewLinks.revokedAt)));
}

function insertViewLink(db: Db, playbookId: string, passwordHash: string | null) {
  const link = { token: newToken(), passwordHash };
  return {
    link,
    query: db.insert(viewLinks).values({ id: crypto.randomUUID(), playbookId, ...link }),
  };
}

viewLinkRoutes.get("/:id/view-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-view-link" });

  const link = await findActiveViewLink(db, playbookId);

  return c.json<ViewLinkResponse>(link === undefined ? { viewLink: null } : toResponse(link));
});

// At most one link is active per playbook. A second call answers the one that exists and leaves its
// password alone; PATCH changes the password. The lookup saves the hash when a link is there; what
// keeps two calls at once from both creating one is the unique index, and the insert then answers
// the row that won.
viewLinkRoutes.post("/:id/view-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-view-link" });
  const body = await parseJsonBody(c, CreateViewLinkRequest);

  const existing = await findActiveViewLink(db, playbookId);
  if (existing !== undefined) return c.json<ViewLinkResponse>(toResponse(existing));

  const passwordHash = body.password === undefined ? null : await hashPassword(body.password);
  const { link, query } = insertViewLink(db, playbookId, passwordHash);
  const [active] = await query
    .onConflictDoUpdate({
      target: viewLinks.playbookId,
      targetWhere: isNull(viewLinks.revokedAt),
      // Changes nothing: DO UPDATE, unlike DO NOTHING, lets RETURNING answer the row already there.
      set: { playbookId: sql`excluded.playbook_id` },
    })
    .returning({ token: viewLinks.token, passwordHash: viewLinks.passwordHash });
  if (active === undefined) throw new Error("the view link was neither created nor found");

  return c.json<ViewLinkResponse>(toResponse(active), active.token === link.token ? 201 : 200);
});

// Sets or clears the password of the active link. The token stays, so the link already sent out
// keeps working and only the prompt changes.
viewLinkRoutes.patch("/:id/view-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-view-link" });
  const body = await parseJsonBody(c, UpdateViewLinkRequest);

  const existing = await findActiveViewLink(db, playbookId);
  if (existing === undefined) throw apiError(404, "not_found");

  const passwordHash = body.password === null ? null : await hashPassword(body.password);
  await db.update(viewLinks).set({ passwordHash }).where(eq(viewLinks.id, existing.id));

  return c.json<ViewLinkResponse>(toResponse({ token: existing.token, passwordHash }));
});

// A new token under the same password, so that a link that leaked stops working without the owner
// typing the password again. Revoking and inserting are one batch: no moment has two active links.
// Without an active link there is no password to carry over, and a dialog left open in another tab
// would otherwise get an open link back after a revoke.
viewLinkRoutes.post("/:id/view-link/regenerate", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-view-link" });

  const existing = await findActiveViewLink(db, playbookId);
  if (existing === undefined) throw apiError(404, "not_found");
  const { link, query } = insertViewLink(db, playbookId, existing.passwordHash);
  await db.batch([revokeActiveViewLink(db, playbookId), query]);

  return c.json<ViewLinkResponse>(toResponse(link), 201);
});

// The row stays with revoked_at set, like an invite link, so the token cannot come back.
viewLinkRoutes.delete("/:id/view-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-view-link" });

  await revokeActiveViewLink(db, playbookId);

  return c.body(null, 204);
});
