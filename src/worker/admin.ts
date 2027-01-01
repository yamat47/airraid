import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import {
  account,
  inviteLinks,
  memberships,
  playbooks,
  playLinks,
  session,
  snapshots,
  user,
  viewLinks,
} from "../../drizzle/schema";
import {
  ADMIN_PAGE_SIZE,
  type AdminAccount,
  type AdminAccountResponse,
  type AdminAccountsResponse,
  type AdminOverviewResponse,
  type AdminPlaybook,
  type AdminPlaybookResponse,
  type AdminPlaybooksResponse,
  SearchAdminRequest,
  UnlockAdminRequest,
} from "../shared/admin";
import type { ApiErrorResponse } from "../shared/api";
import type { Role } from "../shared/roles";
import {
  actionsOfAccount,
  actionsOfPlaybook,
  adminActionRoutes,
  readActions,
} from "./admin-actions";
import { getAuth } from "./auth";
import { createDb, type Db } from "./db";
import { isSameText, signHmac } from "./hmac";
import { isActiveInviteLink } from "./members";
import { apiError, parseJsonBody } from "./request";
import { claimUnlockAttempt, releaseUnlockAttempt } from "./unlock-attempts";

// /api/admin: what the operator's pages read ("The operator's pages" in docs/design.md). Two
// things open it, the session of an account on the operator list and the passphrase, and to
// everyone else every route here is a path that does not exist.
export type AdminEnv = {
  Bindings: Env;
  Variables: { admin: { readonly userId: string; readonly sessionId: string } };
};

export const adminRoutes = new Hono<AdminEnv>();

const UNLOCK_COOKIE = "admin_unlock";
const UNLOCK_COOKIE_PATH = "/api/admin";
// An hour, so that a browser left open does not stay an operator's for the life of the session.
const UNLOCK_MS = 60 * 60 * 1000;
// A shorter passphrase opens nothing, and neither does one that was never set.
const ADMIN_PASSWORD_MIN_LENGTH = 12;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// The Google accounts on the operator list, a secret of the Worker: addresses separated by
// commas or spaces. A Worker that was given none has no operator.
function adminEmails(env: Env): readonly string[] {
  return String(env.ADMIN_EMAILS ?? "")
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((email) => email !== "");
}

// 404 and not 401 or 403: a caller who is not an operator learns nothing from these routes, not
// even that they are here. The address has to be one Google vouched for.
const requireAdmin = createMiddleware<AdminEnv>(async (c, next) => {
  const result = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (
    result === null ||
    !result.user.emailVerified ||
    !adminEmails(c.env).includes(result.user.email.toLowerCase())
  ) {
    throw apiError(404, "not_found");
  }
  c.set("admin", { userId: result.user.id, sessionId: result.session.id });
  c.header("cache-control", "no-store");
  await next();
});

// The signature covers the session, so the cookie ends with the sign-in and is worth nothing
// under another one, and the passphrase, so changing it locks every browser.
function signUnlock(env: Env, sessionId: string, expiresAt: number): Promise<string> {
  return signHmac(
    env.BETTER_AUTH_SECRET,
    ["admin-unlock", sessionId, expiresAt, env.ADMIN_PASSWORD].join("\n"),
  );
}

// 401 where the operator has not typed the passphrase in the last hour: the page shows the
// prompt on it.
const requireUnlocked = createMiddleware<AdminEnv>(async (c, next) => {
  const [expiresAtText = "", signature = ""] = (getCookie(c, UNLOCK_COOKIE) ?? "").split(".");
  const expiresAt = Number(expiresAtText);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Date.now() ||
    !isSameText(signature, await signUnlock(c.env, c.var.admin.sessionId, expiresAt))
  ) {
    throw apiError(401, "unauthorized");
  }
  await next();
});

adminRoutes.use(requireAdmin);

adminRoutes.post("/unlock", async (c) => {
  const body = await parseJsonBody(c, UnlockAdminRequest);
  const db = createDb(c.env.DB);
  const attemptsKey = `operator:${c.var.admin.userId}`;
  const password = String(c.env.ADMIN_PASSWORD ?? "");

  // Claimed before the passphrase is looked at, as on a view link (view.ts).
  if (!(await claimUnlockAttempt(db, attemptsKey))) throw apiError(429, "too_many_attempts");
  // Both sides go through the HMAC first, so that the comparison is of two values of one length
  // and says nothing about how long the passphrase is.
  const isRight =
    password.length >= ADMIN_PASSWORD_MIN_LENGTH &&
    isSameText(
      await signHmac(c.env.BETTER_AUTH_SECRET, body.password),
      await signHmac(c.env.BETTER_AUTH_SECRET, password),
    );
  if (!isRight) return c.json<ApiErrorResponse>({ error: "wrong_password" }, 401);
  await releaseUnlockAttempt(db, attemptsKey);

  const expiresAt = Date.now() + UNLOCK_MS;
  const signature = await signUnlock(c.env, c.var.admin.sessionId, expiresAt);
  setCookie(c, UNLOCK_COOKIE, `${expiresAt}.${signature}`, {
    path: UNLOCK_COOKIE_PATH,
    httpOnly: true,
    secure: true,
    // Strict, where the session cookie is Lax: no request that starts on another site carries it.
    sameSite: "Strict",
    maxAge: UNLOCK_MS / 1000,
  });
  return c.body(null, 204);
});

// Registered after the unlock route, which it must not cover, and before every other one.
adminRoutes.use(requireUnlocked);

// What the pages ask first: 204 to an operator who has typed the passphrase.
adminRoutes.get("/session", (c) => c.body(null, 204));

adminRoutes.get("/overview", async (c) => {
  const db = createDb(c.env.DB);
  const [
    [accounts],
    [recentAccounts],
    [allPlaybooks],
    [published],
    [suspendedAccounts],
    [suspendedPlaybooks],
  ] = await db.batch([
    db.select({ total: count() }).from(user),
    db
      .select({ total: count() })
      .from(user)
      .where(gte(user.createdAt, new Date(Date.now() - THIRTY_DAYS_MS))),
    db.select({ total: count() }).from(playbooks),
    // A playbook has one snapshot row from its first publish on.
    db.select({ total: count() }).from(snapshots),
    db.select({ total: count() }).from(user).where(isNotNull(user.suspendedAt)),
    db.select({ total: count() }).from(playbooks).where(isNotNull(playbooks.suspendedAt)),
  ]);

  return c.json<AdminOverviewResponse>({
    accounts: accounts?.total ?? 0,
    accountsLast30Days: recentAccounts?.total ?? 0,
    suspendedAccounts: suspendedAccounts?.total ?? 0,
    playbooks: allPlaybooks?.total ?? 0,
    publishedPlaybooks: published?.total ?? 0,
    suspendedPlaybooks: suspendedPlaybooks?.total ?? 0,
  });
});

// `%` and `_` in what the operator typed are characters to find, not wildcards.
function containing(column: SQLWrapper, text: string): SQL {
  const pattern = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  return sql`${column} like ${pattern} escape '\\'`;
}

type AccountRow = {
  readonly id: string;
  readonly name: string;
  readonly handle: string | null;
  readonly email: string;
  readonly createdAt: Date;
  readonly suspendedAt: Date | null;
};

const ACCOUNT_COLUMNS = {
  id: user.id,
  name: user.name,
  handle: user.handle,
  email: user.email,
  createdAt: user.createdAt,
  suspendedAt: user.suspendedAt,
};

// The counts and the last renewal are read for the accounts of one page by id, in two grouped
// queries, and not per row.
async function describeAccounts(db: Db, rows: readonly AccountRow[]): Promise<AdminAccount[]> {
  if (rows.length === 0) return [];
  const ids = rows.map(({ id }) => id);
  const [roleCounts, lastSeen] = await db.batch([
    db
      .select({ userId: memberships.userId, role: memberships.role, total: count() })
      .from(memberships)
      .where(inArray(memberships.userId, ids))
      .groupBy(memberships.userId, memberships.role),
    db
      .select({
        userId: session.userId,
        // Read as the number the column holds: max() would not go through the column's Date.
        lastSeenAt: sql<number>`max(${session.updatedAt})`,
      })
      .from(session)
      .where(inArray(session.userId, ids))
      .groupBy(session.userId),
  ]);

  const countOf = (userId: string, role: Role) =>
    roleCounts.find((row) => row.userId === userId && row.role === role)?.total ?? 0;
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.getTime(),
    suspendedAt: row.suspendedAt?.getTime() ?? null,
    lastSeenAt: lastSeen.find(({ userId }) => userId === row.id)?.lastSeenAt ?? null,
    ownedPlaybooks: countOf(row.id, "owner"),
    // Every playbook of someone else the account is in.
    joinedPlaybooks: countOf(row.id, "editor"),
  }));
}

adminRoutes.post("/accounts/search", async (c) => {
  const { query, page } = await parseJsonBody(c, SearchAdminRequest);
  const db = createDb(c.env.DB);
  const filter =
    query === ""
      ? undefined
      : or(
          containing(user.email, query),
          containing(user.name, query),
          containing(user.handle, query),
        );

  const [rows, [matching]] = await db.batch([
    db
      .select(ACCOUNT_COLUMNS)
      .from(user)
      .where(filter)
      .orderBy(desc(user.createdAt), asc(user.id))
      .limit(ADMIN_PAGE_SIZE)
      .offset((page - 1) * ADMIN_PAGE_SIZE),
    db.select({ total: count() }).from(user).where(filter),
  ]);

  return c.json<AdminAccountsResponse>({
    accounts: await describeAccounts(db, rows),
    total: matching?.total ?? 0,
  });
});

adminRoutes.get("/accounts/:id", async (c) => {
  const db = createDb(c.env.DB);
  const userId = c.req.param("id");
  const [rows, providers, joined] = await db.batch([
    db.select(ACCOUNT_COLUMNS).from(user).where(eq(user.id, userId)),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, userId)),
    db
      .select({
        id: playbooks.id,
        code: playbooks.code,
        role: memberships.role,
        joinedAt: memberships.createdAt,
        deletedAt: playbooks.deletedAt,
        suspendedAt: playbooks.suspendedAt,
      })
      .from(memberships)
      .innerJoin(playbooks, eq(memberships.playbookId, playbooks.id))
      .where(eq(memberships.userId, userId))
      .orderBy(asc(memberships.createdAt), asc(playbooks.id)),
  ]);
  const [described] = await describeAccounts(db, rows);
  if (described === undefined) throw apiError(404, "not_found");

  return c.json<AdminAccountResponse>({
    account: described,
    providers: providers.map(({ providerId }) => providerId),
    playbooks: joined,
    actions: await readActions(db, actionsOfAccount(userId)),
  });
});

type PlaybookRow = Pick<
  AdminPlaybook,
  "id" | "code" | "owner" | "createdAt" | "updatedAt" | "deletedAt" | "suspendedAt"
>;

// The owner's id is read from the playbook's row and not from the user's: in a batch D1 answers a
// row by its column names, and two columns called "id" would be one.
const PLAYBOOK_COLUMNS = {
  id: playbooks.id,
  code: playbooks.code,
  createdAt: playbooks.createdAt,
  updatedAt: playbooks.updatedAt,
  deletedAt: playbooks.deletedAt,
  suspendedAt: playbooks.suspendedAt,
  owner: { id: playbooks.ownerId, name: user.name, handle: user.handle },
};

// What the operator has of a playbook is its code, its id from an address a user sent, or the
// address of one of its links from a report. Of a pasted address the part after /v/, /p/, /join/,
// or /playbooks/ is taken.
function searchTermOf(query: string): string {
  const segments = query.split(/[/?#]/).filter((segment) => segment !== "");
  const marker = segments.findIndex((segment) => ["v", "p", "join", "playbooks"].includes(segment));
  return (marker === -1 ? segments.at(-1) : segments.at(marker + 1)) ?? "";
}

// A link that was switched off still finds its playbook: a report can name an old address.
function playbookFilter(db: Db, query: string): SQL | undefined {
  const term = searchTermOf(query);
  if (term === "") return undefined;
  return or(
    eq(playbooks.code, term.toUpperCase()),
    eq(playbooks.id, term.toLowerCase()),
    inArray(
      playbooks.id,
      db.select({ id: viewLinks.playbookId }).from(viewLinks).where(eq(viewLinks.token, term)),
    ),
    inArray(
      playbooks.id,
      db
        .select({ id: inviteLinks.playbookId })
        .from(inviteLinks)
        .where(eq(inviteLinks.token, term)),
    ),
    // A play link is open to anyone, so it is the address a report is most likely to name.
    inArray(
      playbooks.id,
      db.select({ id: playLinks.playbookId }).from(playLinks).where(eq(playLinks.token, term)),
    ),
  );
}

async function describePlaybooks(db: Db, rows: readonly PlaybookRow[]): Promise<AdminPlaybook[]> {
  if (rows.length === 0) return [];
  const ids = rows.map(({ id }) => id);
  const [memberCounts, published, activeViewLinks, activeInviteLinks] = await db.batch([
    db
      .select({ playbookId: memberships.playbookId, total: count() })
      .from(memberships)
      .where(inArray(memberships.playbookId, ids))
      .groupBy(memberships.playbookId),
    db
      .select({ playbookId: snapshots.playbookId, publishedAt: snapshots.publishedAt })
      .from(snapshots)
      .where(inArray(snapshots.playbookId, ids)),
    db
      .select({
        playbookId: viewLinks.playbookId,
        // Whether there is a hash, and not the hash, which has no business in the Worker's memory
        // here.
        hasPassword: sql<number>`${viewLinks.passwordHash} is not null`,
      })
      .from(viewLinks)
      .where(and(inArray(viewLinks.playbookId, ids), isNull(viewLinks.revokedAt))),
    db
      .select({ playbookId: inviteLinks.playbookId })
      .from(inviteLinks)
      .where(and(inArray(inviteLinks.playbookId, ids), isActiveInviteLink(Date.now()))),
  ]);

  return rows.map((row) => {
    const isOfRow = ({ playbookId }: { readonly playbookId: string }) => playbookId === row.id;
    const viewLink = activeViewLinks.find(isOfRow);
    return {
      ...row,
      members: memberCounts.find(isOfRow)?.total ?? 0,
      publishedAt: published.find(isOfRow)?.publishedAt ?? null,
      viewLink: viewLink === undefined ? "off" : viewLink.hasPassword === 1 ? "password" : "open",
      hasInviteLink: activeInviteLinks.some(isOfRow),
    };
  });
}

adminRoutes.post("/playbooks/search", async (c) => {
  const { query, page } = await parseJsonBody(c, SearchAdminRequest);
  const db = createDb(c.env.DB);
  const filter = playbookFilter(db, query);

  const [rows, [matching]] = await db.batch([
    db
      .select(PLAYBOOK_COLUMNS)
      .from(playbooks)
      .innerJoin(user, eq(playbooks.ownerId, user.id))
      .where(filter)
      .orderBy(desc(playbooks.updatedAt), asc(playbooks.id))
      .limit(ADMIN_PAGE_SIZE)
      .offset((page - 1) * ADMIN_PAGE_SIZE),
    db.select({ total: count() }).from(playbooks).where(filter),
  ]);

  return c.json<AdminPlaybooksResponse>({
    playbooks: await describePlaybooks(db, rows),
    total: matching?.total ?? 0,
  });
});

adminRoutes.get("/playbooks/:id", async (c) => {
  const db = createDb(c.env.DB);
  const playbookId = c.req.param("id");
  const [rows, members] = await db.batch([
    db
      .select(PLAYBOOK_COLUMNS)
      .from(playbooks)
      .innerJoin(user, eq(playbooks.ownerId, user.id))
      .where(eq(playbooks.id, playbookId)),
    db
      .select({
        userId: memberships.userId,
        name: user.name,
        handle: user.handle,
        role: memberships.role,
        joinedAt: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(user, eq(memberships.userId, user.id))
      .where(eq(memberships.playbookId, playbookId))
      .orderBy(asc(memberships.createdAt), asc(memberships.userId)),
  ]);
  const [described] = await describePlaybooks(db, rows);
  if (described === undefined) throw apiError(404, "not_found");
  members.sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));

  return c.json<AdminPlaybookResponse>({
    playbook: described,
    members,
    actions: await readActions(db, actionsOfPlaybook(playbookId)),
  });
});

// What the operator does (admin-actions.ts), behind the two checks above like what is read.
adminRoutes.route("/", adminActionRoutes);
