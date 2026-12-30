import { and, asc, eq, gt, isNull, lte, ne, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { inviteLinks, memberships, playbooks, user } from "../../drizzle/schema";
import {
  INVITE_LINK_LIFETIME_MS,
  type InvitationResponse,
  type InviteLinkResponse,
  type JoinResponse,
  type MemberResponse,
  type MembersResponse,
  SetInviteLinkRoleRequest,
  SetMemberRoleRequest,
  TransferPlaybookRequest,
} from "../shared/api";
import { authorize } from "./authorize";
import { createDb, type Db } from "./db";
import { recordEvent } from "./events";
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
  await recordEvent(db, {
    playbookId,
    actorId: c.var.user.id,
    action: "playbook.transferred",
    subject: { userId: body.userId },
  });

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
  await recordEvent(db, {
    playbookId,
    actorId: c.var.user.id,
    action: "member.role_changed",
    subject: { userId: memberId, role: body.role },
  });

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
    recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "member.removed",
      subject: { userId: memberId },
    }),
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
  await recordEvent(db, { playbookId, actorId: c.var.user.id, action: "member.left" });

  return c.body(null, 204);
});

// A link works while it is neither revoked nor past its time. An expired link reads as none
// everywhere, on the operator's pages too; its row stays unrevoked until the next link is made,
// which revokes it.
export function isActiveInviteLink(now: number) {
  return and(isNull(inviteLinks.revokedAt), gt(inviteLinks.expiresAt, now));
}

const inviteLinkColumns = {
  token: inviteLinks.token,
  role: inviteLinks.role,
  // Never null on a link that is active (isActiveInviteLink).
  expiresAt: sql<number>`${inviteLinks.expiresAt}`,
};

async function findActiveInviteLink(db: Db, playbookId: string) {
  const [link] = await db
    .select(inviteLinkColumns)
    .from(inviteLinks)
    .where(and(eq(inviteLinks.playbookId, playbookId), isActiveInviteLink(Date.now())));
  return link;
}

// Revoking keeps the row with revoked_at set, so the token cannot be reissued by accident.
export function revokeInviteLink(db: Db, playbookId: string) {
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
// two calls at once, and the insert answers the row that won. A link past its time is revoked
// first: the index counts it until then.
membershipRoutes.post("/:id/invite-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });

  const token = crypto.randomUUID();
  const now = Date.now();
  const [, [active]] = await db.batch([
    db
      .update(inviteLinks)
      .set({ revokedAt: now })
      .where(
        and(
          eq(inviteLinks.playbookId, playbookId),
          isNull(inviteLinks.revokedAt),
          or(isNull(inviteLinks.expiresAt), lte(inviteLinks.expiresAt, now)),
        ),
      ),
    db
      .insert(inviteLinks)
      .values({
        id: crypto.randomUUID(),
        playbookId,
        token,
        expiresAt: now + INVITE_LINK_LIFETIME_MS,
      })
      .onConflictDoUpdate({
        target: inviteLinks.playbookId,
        targetWhere: isNull(inviteLinks.revokedAt),
        // Changes nothing: DO UPDATE, unlike DO NOTHING, lets RETURNING answer the row already there.
        set: { playbookId: sql`excluded.playbook_id` },
      })
      .returning(inviteLinkColumns),
  ]);
  if (active === undefined) throw new Error("the invite link was neither created nor found");
  const isNew = active.token === token;
  if (isNew) {
    await recordEvent(db, {
      playbookId,
      actorId: c.var.user.id,
      action: "invite_link.created",
      subject: { role: active.role },
      at: now,
    });
  }

  return c.json<InviteLinkResponse>({ inviteLink: active }, isNew ? 201 : 200);
});

// What the coaches who join from now on become. The ones who joined already keep their role.
membershipRoutes.put("/:id/invite-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });
  const body = await parseJsonBody(c, SetInviteLinkRoleRequest);

  const [inviteLink] = await db
    .update(inviteLinks)
    .set({ role: body.role })
    .where(and(eq(inviteLinks.playbookId, playbookId), isActiveInviteLink(Date.now())))
    .returning(inviteLinkColumns);
  if (inviteLink === undefined) throw apiError(404, "not_found");
  await recordEvent(db, {
    playbookId,
    actorId: c.var.user.id,
    action: "invite_link.role_changed",
    subject: { role: body.role },
  });

  return c.json<InviteLinkResponse>({ inviteLink });
});

membershipRoutes.delete("/:id/invite-link", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  await authorize(db, { userId: c.var.user.id, playbookId, action: "manage-members" });

  // Switching off a link that is not on is not something that was done to the playbook.
  const revoked = await revokeInviteLink(db, playbookId).returning({ id: inviteLinks.id });
  if (revoked.length > 0) {
    await recordEvent(db, { playbookId, actorId: c.var.user.id, action: "invite_link.revoked" });
  }

  return c.body(null, 204);
});

// /api/join/<token>: the signed-in caller reads what an active invite link invites them to, and
// joins the playbook behind it in the role the link gives. The caller is not a member yet, so
// these are the routes under a session that do not go through authorize; the token is the
// authorization.
export const joinRoutes = new Hono<SignedInEnv>();

joinRoutes.use(requireSession, requireProfile);

// The link of a deleted playbook reads as gone, and works again if the owner restores the playbook.
// So does the link of a suspended one, until the operator lifts the suspension.
async function requireInvitation(db: Db, token: string) {
  const [link] = await db
    .select({ playbookId: inviteLinks.playbookId, role: inviteLinks.role })
    .from(inviteLinks)
    .innerJoin(playbooks, eq(inviteLinks.playbookId, playbooks.id))
    .where(
      and(
        eq(inviteLinks.token, token),
        isActiveInviteLink(Date.now()),
        isNull(playbooks.deletedAt),
        isNull(playbooks.suspendedAt),
      ),
    );
  if (link === undefined) throw apiError(404, "not_found");
  return link;
}

function findMembership(db: Db, playbookId: string, userId: string) {
  return db.query.memberships.findFirst({
    columns: { role: true },
    where: and(eq(memberships.playbookId, playbookId), eq(memberships.userId, userId)),
  });
}

// Read before joining, so that a coach sees which playbook they are about to be in, and whose.
// The title and the owner's name are all it tells someone who holds the link.
joinRoutes.get("/:token", async (c) => {
  const db = createDb(c.env.DB);
  const link = await requireInvitation(db, c.req.param("token"));

  const [[invitation], membership] = await Promise.all([
    db
      .select({
        id: playbooks.id,
        title: playbooks.title,
        ownerName: user.name,
        ownerHandle: user.handle,
      })
      .from(playbooks)
      .innerJoin(user, eq(playbooks.ownerId, user.id))
      .where(eq(playbooks.id, link.playbookId)),
    findMembership(db, link.playbookId, c.var.user.id),
  ]);
  if (invitation === undefined) throw apiError(404, "not_found");

  return c.json<InvitationResponse>({
    playbook: { id: invitation.id, title: invitation.title },
    owner: { name: invitation.ownerName, handle: invitation.ownerHandle },
    role: link.role,
    membership: membership?.role ?? null,
  });
});

// Joining twice, or the owner joining through their own link, changes nothing and answers the
// membership that exists: a link for viewers does not make an editor a viewer.
joinRoutes.post("/:token", async (c) => {
  const db = createDb(c.env.DB);
  const link = await requireInvitation(db, c.req.param("token"));

  // The membership is the primary key, so a second request for the same user (the link opened in
  // two tabs) inserts nothing, and both answer the row that is there.
  const joined = await db
    .insert(memberships)
    .values({
      playbookId: link.playbookId,
      userId: c.var.user.id,
      role: link.role,
      createdAt: Date.now(),
    })
    .onConflictDoNothing()
    .returning({ role: memberships.role });
  if (joined.length > 0) {
    await recordEvent(db, {
      playbookId: link.playbookId,
      actorId: c.var.user.id,
      action: "member.joined",
      subject: { role: link.role },
    });
    return c.json<JoinResponse>({ playbookId: link.playbookId, role: link.role }, 201);
  }

  const existing = await findMembership(db, link.playbookId, c.var.user.id);
  // Removed between the two statements: the link is still active, so opening it again joins.
  if (existing === undefined) throw apiError(404, "not_found");

  return c.json<JoinResponse>({ playbookId: link.playbookId, role: existing.role });
});
