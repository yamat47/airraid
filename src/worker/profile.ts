import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { account, memberships, playbooks, user } from "../../drizzle/schema";
import {
  DeleteAccountRequest,
  type OwnedPlaybook,
  type OwnedPlaybooksResponse,
  type ProfileResponse,
  UpdateProfileRequest,
} from "../shared/api";
import { createDb, type Db } from "./db";
import { deletePlaybook } from "./delete-playbook";
import { apiError, parseJsonBody } from "./request";
import { requireSession, type SignedInEnv } from "./session";
import { transferPlaybook } from "./transfer-playbook";

// /api/me: the signed-in user's own profile, the user ID and the name the other coaches see them
// under. The one group of routes a user without a user ID can call, since this is where they get it.
export const profileRoutes = new Hono<SignedInEnv>();

profileRoutes.use(requireSession);

async function readProfile(db: Db, userId: string): Promise<ProfileResponse["profile"]> {
  const [row, accounts] = await Promise.all([
    db.query.user.findFirst({
      columns: { id: true, handle: true, name: true, email: true },
      where: eq(user.id, userId),
    }),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, userId)),
  ]);
  if (row === undefined) throw apiError(404, "not_found");
  return { ...row, providers: accounts.map(({ providerId }) => providerId) };
}

profileRoutes.get("/", async (c) => {
  const db = createDb(c.env.DB);
  return c.json<ProfileResponse>({ profile: await readProfile(db, c.var.user.id) });
});

// Both values together: the screen that asks for the user ID asks for the name next to it, and the
// profile page saves the two as one form.
profileRoutes.put("/", async (c) => {
  const body = await parseJsonBody(c, UpdateProfileRequest);
  const db = createDb(c.env.DB);

  // The unique index decides between two users asking for one ID at the same moment, which a
  // lookup before the update could not. D1 reports the failed statement as a plain error, so the
  // lookup comes after it and tells a taken ID from any other failure.
  const [updated] = await db
    .update(user)
    .set({ handle: body.handle, name: body.name })
    .where(eq(user.id, c.var.user.id))
    .returning({ id: user.id })
    .catch(async (error: unknown) => {
      const holder = await db.query.user.findFirst({
        columns: { id: true },
        where: eq(user.handle, body.handle),
      });
      if (holder !== undefined && holder.id !== c.var.user.id) throw apiError(409, "handle_taken");
      throw error;
    });
  if (updated === undefined) throw apiError(404, "not_found");

  return c.json<ProfileResponse>({ profile: await readProfile(db, c.var.user.id) });
});

async function findOwnedPlaybooks(db: Db, userId: string): Promise<OwnedPlaybook[]> {
  const isOwned = eq(playbooks.ownerId, userId);
  const [owned, editors] = await db.batch([
    db
      .select({ id: playbooks.id, title: playbooks.title })
      .from(playbooks)
      .where(isOwned)
      .orderBy(asc(playbooks.title)),
    db
      .select({
        playbookId: memberships.playbookId,
        userId: memberships.userId,
        name: user.name,
        handle: user.handle,
      })
      .from(memberships)
      .innerJoin(playbooks, eq(memberships.playbookId, playbooks.id))
      .innerJoin(user, eq(memberships.userId, user.id))
      .where(and(isOwned, eq(memberships.role, "editor")))
      .orderBy(asc(memberships.createdAt)),
  ]);

  return owned.map((playbook) => ({
    ...playbook,
    editors: editors
      .filter((editor) => editor.playbookId === playbook.id)
      .map(({ userId: editorId, name, handle }) => ({ userId: editorId, name, handle })),
  }));
}

// Read by the page that deletes the account. GET /api/playbooks would not do: it asks for a user
// ID, and an account can be deleted without ever having chosen one.
profileRoutes.get("/owned-playbooks", async (c) => {
  const owned = await findOwnedPlaybooks(createDb(c.env.DB), c.var.user.id);
  return c.json<OwnedPlaybooksResponse>({ playbooks: owned });
});

// Whether the request still fits what the caller owns: every playbook is in it, a new owner is an
// editor of theirs, and nobody has joined a playbook that is to be deleted since it was shown.
function isUpToDate(request: DeleteAccountRequest, owned: readonly OwnedPlaybook[]): boolean {
  const named = new Map(request.playbooks.map((playbook) => [playbook.id, playbook]));
  if (named.size !== owned.length || request.playbooks.length !== owned.length) return false;
  return owned.every(({ id, editors }) => {
    const playbook = named.get(id);
    if (playbook === undefined) return false;
    const { newOwnerId, editorIds } = playbook;
    return newOwnerId === null
      ? editors.every((editor) => editorIds.includes(editor.userId))
      : editors.some((editor) => editor.userId === newOwnerId);
  });
}

// Better Auth's own route for this stays off: it wants a sign-in from the last day or an email, and
// it knows nothing of the playbooks. They go first, one by one, so that a failure on the way leaves
// an account whose owner can sign in and finish. The ones handed over go before the ones deleted:
// a transfer that is refused then stops the request before anything is lost. The user's row takes
// the sessions, the Google account, and the memberships in other coaches' playbooks by cascade.
profileRoutes.delete("/", async (c) => {
  const body = await parseJsonBody(c, DeleteAccountRequest);
  const db = createDb(c.env.DB);
  const userId = c.var.user.id;

  const owned = await findOwnedPlaybooks(db, userId);
  if (!isUpToDate(body, owned)) throw apiError(409, "playbooks_changed");

  for (const { id, newOwnerId } of body.playbooks) {
    if (newOwnerId === null) continue;
    const isTransferred = await transferPlaybook(db, {
      playbookId: id,
      fromUserId: userId,
      toUserId: newOwnerId,
    });
    if (!isTransferred) throw apiError(409, "playbooks_changed");
  }
  for (const { id, newOwnerId } of body.playbooks) {
    if (newOwnerId === null) await deletePlaybook(db, c.env.SNAPSHOTS, id);
  }
  await db.delete(user).where(eq(user.id, userId));

  return c.body(null, 204);
});
