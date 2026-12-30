import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { inviteLinks, memberships, user } from "../../drizzle/schema";
import {
  type InviteLinkResponse,
  type JoinResponse,
  type MemberResponse,
  type MembersResponse,
  SetMemberRoleRequest,
  TransferPlaybookRequest,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { apiError, parseJsonBody } from "./request";
import { requireProfile, requireSession, type SignedInEnv } from "./session";
import { transferPlaybook } from "./transfer-playbook";

// /api/playbooks/<id>/members and /api/playbooks/<id>/invite-link: who is in a playbook and how an
// editor gets in. Nested under playbookRoutes (playbooks.ts), whose requireSession and
// requireProfile cover these routes too; a second requireSession here would look the session up
// twice per request.
export const membershipRoutes = new Hono<SignedInEnv>();

// The owner first, then the other coaches in the order they joined, so the list reads the same for
// everyone.
membershipRoutes.get("/:id/members", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "view-playbook" });

  const members = await db
    .select({
      userId: memberships.userId,
      name: user.name,
      // Null only for a member from before user IDs: nobody creates or joins a playbook without
      // one since (requireProfile).
      handle: user.handle,
      role: memberships.role,
      joinedAt: memberships.createdAt,
    })
    .from(memberships)
    .innerJoin(user, eq(memberships.userId, user.id))
    .where(eq(memberships.playbookId, playbookId))
    .orderBy(asc(memberships.createdAt));
  members.sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));

  return c.json<MembersResponse>({ members });
});

// Hands the playbook over to one of its coaches at once, without asking them: there is no email to
// ask with, and the new owner can hand it back.
membershipRoutes.put("/:id/owner", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "transfer-playbook" });
  const body = await parseJsonBody(c, TransferPlaybookRequest);

  const isTransferred = await transferPlaybook(db, {
    playbookId,
    fromUserId: c.var.user.id,
    toUserId: body.userId,
  });
  if (!isTransferred) throw apiError(404, "not_found");

  return c.body(null, 204);
});

// Makes an editor a viewer or a viewer an editor. The owner's row has no other role to take: the
// owner hands the playbook over instead.
membershipRoutes.put("/:id/members/:userId", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const memberId = c.req.param("userId");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });
  const body = await parseJsonBody(c, SetMemberRoleRequest);

  // The owner is left out by the update itself: a transfer since the check above would otherwise
  // leave a playbook whose owner has an editor's row.
  const [member] = await db
    .update(memberships)
    .set({ role: body.role })
    .where(
      and(
        eq(memberships.playbookId, playbookId),
        eq(memberships.userId, memberId),
        ne(memberships.role, "owner"),
      ),
    )
    .returning({ userId: memberships.userId, role: memberships.role });
  if (member === undefined) {
    throw memberId === c.var.user.id
      ? apiError(400, "owner_role_fixed")
      : apiError(404, "not_found");
  }

  return c.json<MemberResponse>({ member });
});

// The owner's row is not removable: a playbook always has its owner, who hands it over instead.
membershipRoutes.delete("/:id/members/:userId", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const memberId = c.req.param("userId");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });

  const member = await db.query.memberships.findFirst({
    columns: { role: true },
    where: and(eq(memberships.playbookId, playbookId), eq(memberships.userId, memberId)),
  });
  if (member === undefined) throw apiError(404, "not_found");
  if (member.role === "owner") throw apiError(400, "owner_not_removable");

  // The invite link goes with them: the coach joined through it, and opening it again would put
  // them back. The coaches it had not reached yet need the next one.
  await db.batch([
    db
      .delete(memberships)
      .where(and(eq(memberships.playbookId, playbookId), eq(memberships.userId, memberId))),
    revokeInviteLink(db, playbookId),
  ]);

  return c.body(null, 204);
});

// A coach leaves by themselves. The invite link stays as it is, unlike when the owner removes
// a coach: the owner decided nothing here, and the link is not the coach's to switch off.
membershipRoutes.delete("/:id/membership", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "leave-playbook" });

  // The role is in the delete too: a transfer that made the caller the owner since the check
  // above would otherwise leave a playbook whose owner is not in it.
  const left = await db
    .delete(memberships)
    .where(
      and(
        eq(memberships.playbookId, playbookId),
        eq(memberships.userId, c.var.user.id),
        ne(memberships.role, "owner"),
      ),
    )
    .returning({ userId: memberships.userId });
  if (left.length === 0) throw apiError(403, "forbidden");

  return c.body(null, 204);
});

async function findActiveInviteLink(db: Db, playbookId: string) {
  return db.query.inviteLinks.findFirst({
    columns: { token: true },
    where: and(eq(inviteLinks.playbookId, playbookId), isNull(inviteLinks.revokedAt)),
  });
}

// Revoking keeps the row with revoked_at set, so the token cannot be reissued by accident.
function revokeInviteLink(db: Db, playbookId: string) {
  return db
    .update(inviteLinks)
    .set({ revokedAt: Date.now() })
    .where(and(eq(inviteLinks.playbookId, playbookId), isNull(inviteLinks.revokedAt)));
}

membershipRoutes.get("/:id/invite-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });

  const inviteLink = await findActiveInviteLink(db, playbookId);

  return c.json<InviteLinkResponse>({ inviteLink: inviteLink ?? null });
});

// At most one link is active per playbook, so a second call returns the one that exists instead of
// making a second token that would have to be revoked separately. The unique index decides between
// two calls at once, and the insert answers the row that won.
membershipRoutes.post("/:id/invite-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });

  const token = crypto.randomUUID();
  const [active] = await db
    .insert(inviteLinks)
    .values({ id: crypto.randomUUID(), playbookId, token })
    .onConflictDoUpdate({
      target: inviteLinks.playbookId,
      targetWhere: isNull(inviteLinks.revokedAt),
      // Changes nothing: DO UPDATE, unlike DO NOTHING, lets RETURNING answer the row already there.
      set: { playbookId: sql`excluded.playbook_id` },
    })
    .returning({ token: inviteLinks.token });
  if (active === undefined) throw new Error("the invite link was neither created nor found");

  return c.json<InviteLinkResponse>({ inviteLink: active }, active.token === token ? 201 : 200);
});

membershipRoutes.delete("/:id/invite-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });

  await revokeInviteLink(db, playbookId);

  return c.body(null, 204);
});

// /api/join/<token>: the signed-in caller becomes an editor of the playbook behind an active invite
// link. The caller is not a member yet, so this is the one route under a session that does not go
// through authorize; the token is the authorization.
export const joinRoutes = new Hono<SignedInEnv>();

joinRoutes.use(requireSession, requireProfile);

// Opening the link twice, or the owner opening their own link, changes nothing and answers the
// membership that exists, so the page can send the user to the playbook either way.
joinRoutes.post("/:token", async (c) => {
  const db = createDb(c.env.DB);
  const link = await db.query.inviteLinks.findFirst({
    columns: { playbookId: true },
    where: and(eq(inviteLinks.token, c.req.param("token")), isNull(inviteLinks.revokedAt)),
  });
  if (link === undefined) throw apiError(404, "not_found");

  // The membership is the primary key, so a second request for the same user (the link opened in
  // two tabs) inserts nothing, and both answer the row that is there.
  const joined = await db
    .insert(memberships)
    .values({
      playbookId: link.playbookId,
      userId: c.var.user.id,
      role: "editor",
      createdAt: Date.now(),
    })
    .onConflictDoNothing()
    .returning({ role: memberships.role });
  if (joined.length > 0) {
    return c.json<JoinResponse>({ playbookId: link.playbookId, role: "editor" }, 201);
  }

  const existing = await db.query.memberships.findFirst({
    columns: { role: true },
    where: and(eq(memberships.playbookId, link.playbookId), eq(memberships.userId, c.var.user.id)),
  });
  // Removed between the two statements: the link is still active, so opening it again joins.
  if (existing === undefined) throw apiError(404, "not_found");

  return c.json<JoinResponse>({ playbookId: link.playbookId, role: existing.role });
});
