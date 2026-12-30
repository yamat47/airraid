import { and, count, desc, eq, inArray, isNotNull, isNull, type SQL } from "drizzle-orm";
import { Hono } from "hono";
import {
  inviteLinks,
  memberships,
  operatorActions,
  playbooks,
  session,
  user,
  viewLinks,
} from "../../drizzle/schema";
import {
  ADMIN_PAGE_SIZE,
  AddAdminMemberRequest,
  type AdminAction,
  type AdminActionName,
  AdminActionRequest,
  type AdminActionsResponse,
  DeleteAdminAccountRequest,
  TransferAdminPlaybookRequest,
} from "../shared/admin";
import type { AdminEnv } from "./admin";
import { createDb, type Db } from "./db";
import { deletePlaybook } from "./delete-playbook";
import { revokeInviteLink } from "./members";
import { apiError, parseJsonBody } from "./request";
import { transferPlaybook } from "./transfer-playbook";
import { revokeActiveViewLink } from "./view-links";

// What the operator does for an inquiry, under /api/admin behind the same two checks as what the
// operator reads (admin.ts). Every route takes the reason and writes a line of the record, and
// calls what a coach's own route calls, so an account or a playbook ends up as it would have by
// the coach's hand. Two things differ. A playbook the operator deletes is gone at once, where its
// owner's stays 30 days to be restored. And the line goes to the operator's record alone: the
// record of the playbook (events.ts) holds what its coaches did, under their names.
export const adminActionRoutes = new Hono<AdminEnv>();

type ActionTarget = {
  readonly accountId?: string;
  readonly playbook?: { readonly id: string; readonly code: string | null };
};

// The line is written once the change is made, so the record never says what did not happen. The
// operator is answered an error if the line fails, and the page then shows a change without one.
async function recordAction(
  db: Db,
  operatorId: string,
  action: AdminActionName,
  reason: string,
  { accountId, playbook }: ActionTarget,
): Promise<void> {
  await db.insert(operatorActions).values({
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    operatorId,
    action,
    accountId: accountId ?? null,
    playbookId: playbook?.id ?? null,
    playbookCode: playbook?.code ?? null,
    reason,
  });
}

/**
 * One page of the record, the latest first, of everything or of what `filter` keeps. The names
 * are read from the accounts that are still there, in one query for the page.
 */
export async function readActions(
  db: Db,
  filter: SQL | undefined,
  page = 1,
): Promise<AdminAction[]> {
  const rows = await db
    .select()
    .from(operatorActions)
    .where(filter)
    .orderBy(desc(operatorActions.createdAt), desc(operatorActions.id))
    .limit(ADMIN_PAGE_SIZE)
    .offset((page - 1) * ADMIN_PAGE_SIZE);
  if (rows.length === 0) return [];

  // At most two ids a line, so a page stays under the 100 parameters a D1 statement takes.
  const ids = new Set(
    rows.flatMap((row) =>
      row.accountId === null ? [row.operatorId] : [row.operatorId, row.accountId],
    ),
  );
  const people = await db
    .select({ id: user.id, name: user.name, handle: user.handle })
    .from(user)
    .where(inArray(user.id, [...ids]));
  const personOf = (id: string) => people.find((person) => person.id === id);

  return rows.map((row) => ({
    id: row.id,
    at: row.createdAt,
    action: row.action,
    operator: { id: row.operatorId, name: personOf(row.operatorId)?.name ?? null },
    account:
      row.accountId === null
        ? null
        : {
            id: row.accountId,
            name: personOf(row.accountId)?.name ?? null,
            handle: personOf(row.accountId)?.handle ?? null,
          },
    playbook: row.playbookId === null ? null : { id: row.playbookId, code: row.playbookCode },
    reason: row.reason,
  }));
}

export function actionsOfAccount(accountId: string): SQL {
  return eq(operatorActions.accountId, accountId);
}

export function actionsOfPlaybook(playbookId: string): SQL {
  return eq(operatorActions.playbookId, playbookId);
}

adminActionRoutes.get("/actions", async (c) => {
  const page = Number(c.req.query("page") ?? "1");
  if (!Number.isSafeInteger(page) || page < 1) throw apiError(400, "invalid_body");
  const db = createDb(c.env.DB);

  const [actions, [all]] = await Promise.all([
    readActions(db, undefined, page),
    db.select({ total: count() }).from(operatorActions),
  ]);

  return c.json<AdminActionsResponse>({ actions, total: all?.total ?? 0 });
});

async function findAccount(db: Db, accountId: string) {
  const found = await db.query.user.findFirst({
    columns: { id: true },
    where: eq(user.id, accountId),
  });
  if (found === undefined) throw apiError(404, "not_found");
  return found;
}

async function findPlaybook(db: Db, playbookId: string) {
  const found = await db.query.playbooks.findFirst({
    columns: { id: true, code: true, ownerId: true },
    where: eq(playbooks.id, playbookId),
  });
  if (found === undefined) throw apiError(404, "not_found");
  return found;
}

// For an account someone else may be signed in to: every session ends, and the coach signs in
// again with Google.
adminActionRoutes.post("/accounts/:id/sign-out", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const { id: accountId } = await findAccount(db, c.req.param("id"));

  await db.delete(session).where(eq(session.userId, accountId));
  await recordAction(db, c.var.admin.userId, "sign-out-account", reason, { accountId });

  return c.body(null, 204);
});

// What DELETE /api/me does for a coach who can sign in (profile.ts), for one who cannot: the
// playbooks the account owns go first, one by one, and each gets its own line, since its code is
// all that is left of it.
adminActionRoutes.post("/accounts/:id/delete", async (c) => {
  const { reason, playbookIds } = await parseJsonBody(c, DeleteAdminAccountRequest);
  const db = createDb(c.env.DB);
  const { id: accountId } = await findAccount(db, c.req.param("id"));

  const owned = await db
    .select({ id: playbooks.id, code: playbooks.code })
    .from(playbooks)
    .where(eq(playbooks.ownerId, accountId));
  if (!owned.every(({ id }) => playbookIds.includes(id))) throw apiError(409, "playbooks_changed");

  for (const playbook of owned) {
    await deletePlaybook(db, c.env.SNAPSHOTS, playbook.id);
    await recordAction(db, c.var.admin.userId, "delete-playbook", reason, { accountId, playbook });
  }
  await db.delete(user).where(eq(user.id, accountId));
  await recordAction(db, c.var.admin.userId, "delete-account", reason, { accountId });

  return c.body(null, 204);
});

// The new owner is a coach of the playbook already, as when its owner hands it over.
adminActionRoutes.post("/playbooks/:id/owner", async (c) => {
  const { reason, userId } = await parseJsonBody(c, TransferAdminPlaybookRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  const isTransferred = await transferPlaybook(db, {
    playbookId: playbook.id,
    fromUserId: playbook.ownerId,
    toUserId: userId,
  });
  if (!isTransferred) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "transfer-playbook", reason, {
    accountId: userId,
    playbook,
  });

  return c.body(null, 204);
});

// An account becomes an editor without the invite link, by the user ID its coach gave the
// operator: a user ID is unique and a name is not.
adminActionRoutes.post("/playbooks/:id/members", async (c) => {
  const { reason, handle } = await parseJsonBody(c, AddAdminMemberRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  const account = await db.query.user.findFirst({
    columns: { id: true },
    where: eq(user.handle, handle.replace(/^@/, "").toLowerCase()),
  });
  if (account === undefined) throw apiError(404, "unknown_handle");

  const joined = await db
    .insert(memberships)
    .values({
      playbookId: playbook.id,
      userId: account.id,
      role: "editor",
      createdAt: Date.now(),
    })
    .onConflictDoNothing()
    .returning({ userId: memberships.userId });
  if (joined.length === 0) throw apiError(409, "already_member");
  await recordAction(db, c.var.admin.userId, "add-member", reason, {
    accountId: account.id,
    playbook,
  });

  return c.body(null, 204);
});

// As when the owner removes a coach (members.ts): the invite link goes with them, or opening
// it again would put them back.
adminActionRoutes.post("/playbooks/:id/members/:userId/remove", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));
  const accountId = c.req.param("userId");
  const isTheMember = and(
    eq(memberships.playbookId, playbook.id),
    eq(memberships.userId, accountId),
  );

  const member = await db.query.memberships.findFirst({
    columns: { role: true },
    where: isTheMember,
  });
  if (member === undefined) throw apiError(404, "not_found");
  if (member.role === "owner") throw apiError(400, "owner_not_removable");

  await db.batch([db.delete(memberships).where(isTheMember), revokeInviteLink(db, playbook.id)]);
  await recordAction(db, c.var.admin.userId, "remove-member", reason, { accountId, playbook });

  return c.body(null, 204);
});

// 404 where the link is off already: nothing was switched off, so nothing is recorded.
adminActionRoutes.post("/playbooks/:id/invite-link/revoke", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  const revoked = await revokeInviteLink(db, playbook.id).returning({ id: inviteLinks.id });
  if (revoked.length === 0) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "revoke-invite-link", reason, { playbook });

  return c.body(null, 204);
});

adminActionRoutes.post("/playbooks/:id/view-link/revoke", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  const revoked = await revokeActiveViewLink(db, playbook.id).returning({ id: viewLinks.id });
  if (revoked.length === 0) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "revoke-view-link", reason, { playbook });

  return c.body(null, 204);
});

// Suspending and lifting are told apart from a request that changes nothing: 404 where the
// account or the playbook is in that state already, and nothing is recorded.
adminActionRoutes.post("/accounts/:id/suspend", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const accountId = c.req.param("id");

  const suspended = await db
    .update(user)
    .set({ suspendedAt: new Date() })
    .where(and(eq(user.id, accountId), isNull(user.suspendedAt)))
    .returning({ id: user.id });
  if (suspended.length === 0) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "suspend-account", reason, { accountId });

  return c.body(null, 204);
});

adminActionRoutes.post("/accounts/:id/unsuspend", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const accountId = c.req.param("id");

  const lifted = await db
    .update(user)
    .set({ suspendedAt: null })
    .where(and(eq(user.id, accountId), isNotNull(user.suspendedAt)))
    .returning({ id: user.id });
  if (lifted.length === 0) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "lift-account-suspension", reason, { accountId });

  return c.body(null, 204);
});

adminActionRoutes.post("/playbooks/:id/suspend", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  const suspended = await db
    .update(playbooks)
    .set({ suspendedAt: Date.now() })
    .where(and(eq(playbooks.id, playbook.id), isNull(playbooks.suspendedAt)))
    .returning({ id: playbooks.id });
  if (suspended.length === 0) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "suspend-playbook", reason, {
    accountId: playbook.ownerId,
    playbook,
  });

  return c.body(null, 204);
});

adminActionRoutes.post("/playbooks/:id/unsuspend", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  const lifted = await db
    .update(playbooks)
    .set({ suspendedAt: null })
    .where(and(eq(playbooks.id, playbook.id), isNotNull(playbooks.suspendedAt)))
    .returning({ id: playbooks.id });
  if (lifted.length === 0) throw apiError(404, "not_found");
  await recordAction(db, c.var.admin.userId, "lift-playbook-suspension", reason, {
    accountId: playbook.ownerId,
    playbook,
  });

  return c.body(null, 204);
});

adminActionRoutes.post("/playbooks/:id/delete", async (c) => {
  const { reason } = await parseJsonBody(c, AdminActionRequest);
  const db = createDb(c.env.DB);
  const playbook = await findPlaybook(db, c.req.param("id"));

  await deletePlaybook(db, c.env.SNAPSHOTS, playbook.id);
  await recordAction(db, c.var.admin.userId, "delete-playbook", reason, {
    accountId: playbook.ownerId,
    playbook,
  });

  return c.body(null, 204);
});
