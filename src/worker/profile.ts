import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import { Hono } from "hono";
import { account, memberships, playbooks, termsAgreements, user } from "../../drizzle/schema";
import {
  AgreeToTermsRequest,
  DeleteAccountRequest,
  type HandleSuggestionsResponse,
  type OwnedPlaybook,
  type OwnedPlaybooksResponse,
  type ProfileResponse,
  type TermsAgreement,
  UpdateProfileRequest,
} from "../shared/api";
import { TERMS_VERSION } from "../shared/terms";
import { createDb, type Db } from "./db";
import { deletePlaybook } from "./delete-playbook";
import { apiError, parseJsonBody } from "./request";
import { requireSession, type SignedInEnv } from "./session";
import { isOfferedHandle, suggestHandles } from "./user-handles";

// /api/me: the signed-in user's own profile, the user ID and the name the other members see them
// under. The one group of routes a user without a user ID can call, since this is where they get it.
export const profileRoutes = new Hono<SignedInEnv>();

profileRoutes.use(requireSession);

async function readProfile(db: Db, userId: string): Promise<ProfileResponse["profile"]> {
  const [row, accounts, agreements] = await Promise.all([
    db.query.user.findFirst({
      columns: { id: true, handle: true, name: true, email: true },
      where: eq(user.id, userId),
    }),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, userId)),
    db
      .select({ version: termsAgreements.version })
      .from(termsAgreements)
      .where(eq(termsAgreements.userId, userId)),
  ]);
  if (row === undefined) throw apiError(404, "not_found");
  const termsAgreement: TermsAgreement = agreements.some(({ version }) => version === TERMS_VERSION)
    ? "current"
    : agreements.length > 0
      ? "earlier"
      : "none";
  return { ...row, providers: accounts.map(({ providerId }) => providerId), termsAgreement };
}

profileRoutes.get("/", async (c) => {
  const db = createDb(c.env.DB);
  return c.json<ProfileResponse>({ profile: await readProfile(db, c.var.user.id) });
});

profileRoutes.get("/handle-suggestions", async (c) => {
  const handles = await suggestHandles(createDb(c.env.DB));
  return c.json<HandleSuggestionsResponse>({ handles });
});

// The name, and with it the user ID from a user who has none: the screen that asks for the user ID
// asks for the name next to it. The user ID is chosen once and stays, so that it tells one user
// from another for good. Sending the one the user holds changes nothing and is no error, which is
// what a second click on the welcome screen sends.
profileRoutes.put("/", async (c) => {
  const { handle, name } = await parseJsonBody(c, UpdateProfileRequest);
  const db = createDb(c.env.DB);
  const userId = c.var.user.id;

  // The ID a user holds is not checked: one from before the IDs were offered was typed.
  if (handle !== undefined && handle !== c.var.user.handle && !isOfferedHandle(handle)) {
    throw apiError(400, "invalid_body");
  }

  // The unique index decides between two users asking for one ID at the same moment, which a
  // lookup before the update could not. D1 reports the failed statement as a plain error, so the
  // lookup comes after it and tells a taken ID from any other failure.
  const isStillToChoose =
    handle === undefined ? undefined : or(isNull(user.handle), eq(user.handle, handle));
  const [updated] = await db
    .update(user)
    .set(handle === undefined ? { name } : { handle, name })
    .where(and(eq(user.id, userId), isStillToChoose))
    .returning({ id: user.id })
    .catch(async (error: unknown) => {
      if (handle === undefined) throw error;
      const holder = await db.query.user.findFirst({
        columns: { id: true },
        where: eq(user.handle, handle),
      });
      if (holder !== undefined && holder.id !== userId) throw apiError(409, "handle_taken");
      throw error;
    });
  if (updated === undefined) {
    throw handle === undefined
      ? apiError(404, "not_found")
      : apiError(409, "handle_not_changeable");
  }

  return c.json<ProfileResponse>({ profile: await readProfile(db, userId) });
});

// The agreement to the terms of use and the privacy policy, which the welcome screen sends before
// the user ID and an account from before it was asked for sends from the screen it meets in place
// of its pages. The page names the version it showed: one that is no longer in force is refused,
// so that nobody is on record for a text they were not shown. The first agreement to a version
// stands, and a second click changes nothing.
profileRoutes.post("/terms-agreement", async (c) => {
  const { version } = await parseJsonBody(c, AgreeToTermsRequest);
  if (version !== TERMS_VERSION) throw apiError(409, "terms_changed");
  const db = createDb(c.env.DB);
  const userId = c.var.user.id;

  await db
    .insert(termsAgreements)
    .values({ userId, version, agreedAt: Date.now() })
    .onConflictDoNothing();

  return c.json<ProfileResponse>({ profile: await readProfile(db, userId) });
});

// The playbooks the user owns and has in use. The ones they deleted and can still restore are
// theirs too, and are not listed: to the user they are deleted already.
async function findOwnedPlaybooks(db: Db, userId: string): Promise<OwnedPlaybook[]> {
  const isOwned = and(eq(playbooks.ownerId, userId), isNull(playbooks.deletedAt));
  const [owned, others] = await db.batch([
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
      .where(and(isOwned, ne(memberships.role, "owner")))
      .orderBy(asc(memberships.createdAt)),
  ]);

  return owned.map((playbook) => ({
    ...playbook,
    members: others
      .filter((member) => member.playbookId === playbook.id)
      .map(({ userId: memberId, name, handle }) => ({ userId: memberId, name, handle })),
  }));
}

// Read by the page that deletes the account. GET /api/playbooks would not do: it asks for a user
// ID, and an account can be deleted without ever having chosen one.
profileRoutes.get("/owned-playbooks", async (c) => {
  const owned = await findOwnedPlaybooks(createDb(c.env.DB), c.var.user.id);
  return c.json<OwnedPlaybooksResponse>({ playbooks: owned });
});

// Whether the caller was shown everything that would be deleted: every playbook they own, and every
// member who is in one.
function isUpToDate(request: DeleteAccountRequest, owned: readonly OwnedPlaybook[]): boolean {
  const shownMembers = new Map(request.playbooks.map(({ id, memberIds }) => [id, memberIds]));
  return owned.every(({ id, members }) => {
    const memberIds = shownMembers.get(id);
    return memberIds !== undefined && members.every(({ userId }) => memberIds.includes(userId));
  });
}

// Better Auth's own route for this stays off: it wants a sign-in from the last day or an email, and
// it knows nothing of the playbooks. They go first, one by one, so that a failure on the way leaves
// an account whose owner can sign in and delete the rest. The user's row takes the sessions, the
// Google account, and the memberships in other users' playbooks with it by cascade.
profileRoutes.delete("/", async (c) => {
  const body = await parseJsonBody(c, DeleteAccountRequest);
  const db = createDb(c.env.DB);
  const userId = c.var.user.id;

  const owned = await findOwnedPlaybooks(db, userId);
  if (!isUpToDate(body, owned)) throw apiError(409, "playbooks_changed");

  // The playbooks the user deleted earlier and could still restore go with the rest: the row of a
  // user who owns a playbook cannot be deleted, and nobody would be left to restore them.
  const all = await db
    .select({ id: playbooks.id })
    .from(playbooks)
    .where(eq(playbooks.ownerId, userId));
  for (const { id } of all) await deletePlaybook(db, c.env.SNAPSHOTS, id);
  await db.delete(user).where(eq(user.id, userId));

  return c.body(null, 204);
});
