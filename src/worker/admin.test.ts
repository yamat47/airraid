import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AdminAccountResponse,
  AdminAccountsResponse,
  AdminOverviewResponse,
  AdminPlaybookResponse,
  AdminPlaybooksResponse,
} from "../shared/admin";
import type { ApiErrorResponse } from "../shared/api";
import { callApi } from "./test-support/api";
import { seedInviteLink, seedPlay, seedPlaybook, seedSnapshot } from "./test-support/playbooks";
import { signInAgain, signInUser, type TestUser } from "./test-support/users";
import { createViewLink, unlockCookieOf } from "./test-support/view-links";

// The passphrase and the operator list are bindings of vitest.config.ts.
const PASSPHRASE = "a-passphrase-for-the-tests";

// An address is one user's, so the operator is signed in once and every test goes on as them.
let signedInOperator: Promise<TestUser> | undefined;
function signInOperator(): Promise<TestUser> {
  signedInOperator ??= signInUser("Operator", { email: "operator@example.com" });
  return signedInOperator;
}

function typePassphrase(as: TestUser, password = PASSPHRASE): Promise<Response> {
  return callApi("/admin/unlock", { as, method: "POST", body: { password } });
}

/** The operator with the passphrase typed: their session and the unlock cookie. */
async function unlock(operator: TestUser): Promise<TestUser> {
  const response = await typePassphrase(operator);
  return { ...operator, cookie: `${operator.cookie}; ${unlockCookieOf(response)}` };
}

async function signInUnlockedOperator(): Promise<TestUser> {
  return unlock(await signInOperator());
}

// Six letters no other test of the file uses: the tests share one database.
function drawCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) =>
    "BCDFGHJKMNPQRSTVWXYZ".charAt(byte % 20),
  ).join("");
}

afterEach(() => {
  vi.useRealTimers();
});

describe("/api/admin for someone who is not an operator", () => {
  it("answers 404 without a session, as a path that does not exist does", async () => {
    const response = await callApi("/admin/session");

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });

  it("answers 404 to a coach who is not on the operator list, with the passphrase too", async () => {
    const coach = await signInUser("Coach");

    const responses = await Promise.all([
      callApi("/admin/session", { as: coach }),
      callApi("/admin/overview", { as: coach }),
      callApi("/admin/accounts/search", { as: coach, method: "POST", body: {} }),
      typePassphrase(coach),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
    expect(responses.at(-1)?.headers.get("set-cookie")).toBeNull();
  });

  it("answers 404 to an address on the operator list that Google has not verified", async () => {
    const unverified = await signInUser("Unverified", {
      email: "unverified-operator@example.com",
      isEmailVerified: false,
    });

    const response = await typePassphrase(unverified);

    expect(response.status).toBe(404);
  });
});

describe("POST /api/admin/unlock", () => {
  it("answers 401 to an operator who has not typed the passphrase", async () => {
    const operator = await signInOperator();

    const response = await callApi("/admin/session", { as: operator });

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
  });

  it("opens the operator's routes for the session the passphrase was typed in", async () => {
    const operator = await signInOperator();

    const response = await typePassphrase(operator);

    expect(response.status).toBe(204);
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("Path=/api/admin");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Strict");
    const unlocked = { ...operator, cookie: `${operator.cookie}; ${unlockCookieOf(response)}` };
    expect((await callApi("/admin/session", { as: unlocked })).status).toBe(204);
  });

  it("answers 401 wrong_password and sets no cookie for another passphrase", async () => {
    const operator = await signInOperator();

    const response = await typePassphrase(operator, "not-the-passphrase");

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "wrong_password" });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("does not open another session of the operator with the cookie of the first", async () => {
    const first = await signInUnlockedOperator();
    const second = await signInAgain(await signInOperator());
    const unlockCookie = first.cookie.split("; ").at(-1) ?? "";

    const response = await callApi("/admin/session", {
      as: { ...second, cookie: `${second.cookie}; ${unlockCookie}` },
    });

    expect(response.status).toBe(401);
  });

  it("locks the routes again an hour after the passphrase was typed", async () => {
    const operator = await signInUnlockedOperator();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 60 * 60 * 1000);

    const response = await callApi("/admin/session", { as: operator });

    expect(response.status).toBe(401);
  });

  it("answers 429 after ten wrong passphrases, to the right one too", async () => {
    const operator = await signInUser("Guessing", { email: "guessing-operator@example.com" });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await typePassphrase(operator, `guess-${attempt}`);
    }

    const response = await typePassphrase(operator);

    expect(response.status).toBe(429);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "too_many_attempts" });
  });
});

describe("GET /api/admin/overview", () => {
  it("counts the accounts, the playbooks, and the playbooks that are published", async () => {
    const operator = await signInUnlockedOperator();
    const before = await (
      await callApi("/admin/overview", { as: operator })
    ).json<AdminOverviewResponse>();
    const coach = await signInUser("Coach");
    await seedPlaybook({ ownerId: coach.id });
    const publishedId = await seedPlaybook({ ownerId: coach.id });
    await seedSnapshot({ playbookId: publishedId, items: [] });

    const response = await callApi("/admin/overview", { as: operator });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json<AdminOverviewResponse>()).toEqual({
      accounts: before.accounts + 1,
      accountsLast30Days: before.accountsLast30Days + 1,
      playbooks: before.playbooks + 2,
      publishedPlaybooks: before.publishedPlaybooks + 1,
    });
  });
});

describe("POST /api/admin/accounts/search", () => {
  it("finds an account by a part of its email address, with the playbooks it owns and is in", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Head coach", { email: "head.coach@falcons.example" });
    const other = await signInUser("Other owner");
    await seedPlaybook({ ownerId: coach.id });
    await seedPlaybook({ ownerId: coach.id });
    await seedPlaybook({ ownerId: other.id, editorIds: [coach.id] });
    await seedPlaybook({ ownerId: other.id, viewerIds: [coach.id] });

    const response = await callApi("/admin/accounts/search", {
      as: operator,
      method: "POST",
      body: { query: "COACH@falcons" },
    });

    expect(response.status).toBe(200);
    const { accounts, total } = await response.json<AdminAccountsResponse>();
    expect(total).toBe(1);
    expect(accounts).toEqual([
      {
        id: coach.id,
        name: "Head coach",
        handle: coach.handle,
        email: "head.coach@falcons.example",
        createdAt: expect.any(Number),
        lastSeenAt: expect.any(Number),
        ownedPlaybooks: 2,
        joinedPlaybooks: 2,
      },
    ]);
  });

  it("finds an account by its user ID and by its name", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser(`Named ${crypto.randomUUID()}`);

    const [byHandle, byName] = await Promise.all(
      [coach.handle, coach.name].map(async (query) => {
        const response = await callApi("/admin/accounts/search", {
          as: operator,
          method: "POST",
          body: { query },
        });
        return response.json<AdminAccountsResponse>();
      }),
    );

    expect(byHandle?.accounts.map(({ id }) => id)).toEqual([coach.id]);
    expect(byName?.accounts.map(({ id }) => id)).toEqual([coach.id]);
  });

  it("takes a percent sign as a character of the name and not as a wildcard", async () => {
    const operator = await signInUnlockedOperator();
    const marker = crypto.randomUUID();
    const withPercent = await signInUser(`100% ${marker}`);
    await signInUser(`100 yards ${marker}`);

    const response = await callApi("/admin/accounts/search", {
      as: operator,
      method: "POST",
      body: { query: `100% ${marker}` },
    });

    const { accounts } = await response.json<AdminAccountsResponse>();
    expect(accounts.map(({ id }) => id)).toEqual([withPercent.id]);
  });

  it("answers the accounts fifty at a time, the newest first", async () => {
    const operator = await signInUnlockedOperator();
    const marker = crypto.randomUUID();
    const now = Date.now();
    await env.DB.batch(
      Array.from({ length: 51 }, (_, index) =>
        env.DB.prepare(
          "insert into user (id, name, email, email_verified, created_at, updated_at) values (?, ?, ?, 1, ?, ?)",
        ).bind(
          `${marker}-${index}`,
          `Paged ${marker}`,
          `${marker}-${index}@example.com`,
          now + index,
          now,
        ),
      ),
    );

    const [first, second] = await Promise.all(
      [1, 2].map(async (page) => {
        const response = await callApi("/admin/accounts/search", {
          as: operator,
          method: "POST",
          body: { query: marker, page },
        });
        return response.json<AdminAccountsResponse>();
      }),
    );

    expect(first?.total).toBe(51);
    expect(first?.accounts).toHaveLength(50);
    expect(first?.accounts.at(0)?.id).toBe(`${marker}-50`);
    expect(second?.accounts.map(({ id }) => id)).toEqual([`${marker}-0`]);
  });
});

describe("GET /api/admin/accounts/:id", () => {
  it("answers the account with how it signs in and its playbooks by code, without their titles", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    const code = drawCode();
    const playbookId = await seedPlaybook({ ownerId: coach.id, title: "Secret title", code });
    await env.DB.prepare(
      "insert into account (id, account_id, provider_id, user_id, created_at, updated_at) values (?, ?, 'google', ?, ?, ?)",
    )
      .bind(crypto.randomUUID(), crypto.randomUUID(), coach.id, Date.now(), Date.now())
      .run();

    const response = await callApi(`/admin/accounts/${coach.id}`, { as: operator });

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("Secret title");
    const { account, providers, playbooks } = JSON.parse(text) as AdminAccountResponse;
    expect(account).toMatchObject({ id: coach.id, ownedPlaybooks: 1, joinedPlaybooks: 0 });
    expect(providers).toEqual(["google"]);
    expect(playbooks).toEqual([
      { id: playbookId, code, role: "owner", joinedAt: expect.any(Number) },
    ]);
  });

  it("answers 404 for an id no account has", async () => {
    const operator = await signInUnlockedOperator();

    const response = await callApi(`/admin/accounts/${crypto.randomUUID()}`, { as: operator });

    expect(response.status).toBe(404);
  });
});

describe("POST /api/admin/playbooks/search", () => {
  it("finds a playbook by its code in either case and says who is in it and what is switched on", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const code = drawCode();
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id], code });
    await seedSnapshot({ playbookId, items: [] });
    await createViewLink(owner, playbookId, "a password");
    await seedInviteLink({ playbookId });

    const response = await callApi("/admin/playbooks/search", {
      as: operator,
      method: "POST",
      body: { query: code.toLowerCase() },
    });

    expect(response.status).toBe(200);
    const { playbooks, total } = await response.json<AdminPlaybooksResponse>();
    expect(total).toBe(1);
    expect(playbooks).toEqual([
      {
        id: playbookId,
        code,
        owner: { id: owner.id, name: "Owner", handle: owner.handle },
        members: 2,
        createdAt: expect.any(Number),
        updatedAt: expect.any(Number),
        publishedAt: expect.any(Number),
        viewLink: "password",
        hasInviteLink: true,
      },
    ]);
  });

  it("says the invite link is off once it is past its time", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const code = drawCode();
    const playbookId = await seedPlaybook({ ownerId: owner.id, code });
    await seedInviteLink({ playbookId, expiresAt: Date.now() - 1 });

    const response = await callApi("/admin/playbooks/search", {
      as: operator,
      method: "POST",
      body: { query: code },
    });

    const { playbooks } = await response.json<AdminPlaybooksResponse>();
    expect(playbooks.map((playbook) => playbook.hasInviteLink)).toEqual([false]);
  });

  it("says nothing of the title, the plays, or the links of a playbook", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const code = drawCode();
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Secret title", code });
    await seedPlay({ playbookId, position: 0, title: "Secret play" });
    const viewLink = await createViewLink(owner, playbookId);
    const inviteToken = await seedInviteLink({ playbookId });

    const response = await callApi("/admin/playbooks/search", {
      as: operator,
      method: "POST",
      body: { query: code },
    });

    const text = await response.text();
    expect((JSON.parse(text) as AdminPlaybooksResponse).playbooks[0]?.viewLink).toBe("open");
    expect(text).not.toContain("Secret title");
    expect(text).not.toContain("Secret play");
    expect(text).not.toContain(viewLink.token);
    expect(text).not.toContain(inviteToken);
  });

  it("finds a playbook by the address of its pages, its players' link, or an invite link that was switched off", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const viewLink = await createViewLink(owner, playbookId);
    const revokedInvite = await seedInviteLink({ playbookId, revoked: true });

    const found = await Promise.all(
      [
        `https://airraid.test/playbooks/${playbookId}/edit`,
        `https://airraid.test/v/${viewLink.token}#a-play`,
        `https://airraid.test/join/${revokedInvite}`,
        viewLink.token,
      ].map(async (query) => {
        const response = await callApi("/admin/playbooks/search", {
          as: operator,
          method: "POST",
          body: { query },
        });
        const { playbooks } = await response.json<AdminPlaybooksResponse>();
        return playbooks.map(({ id }) => id);
      }),
    );

    expect(found).toEqual([[playbookId], [playbookId], [playbookId], [playbookId]]);
  });

  it("finds nothing for a code no playbook has", async () => {
    const operator = await signInUnlockedOperator();

    const response = await callApi("/admin/playbooks/search", {
      as: operator,
      method: "POST",
      body: { query: "AEIOUA" },
    });

    expect(await response.json<AdminPlaybooksResponse>()).toEqual({ playbooks: [], total: 0 });
  });
});

describe("GET /api/admin/playbooks/:id", () => {
  it("lists the members, the owner first and then the editors in the order they joined", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    // The seed writes both memberships at the same instant; the owner's is made the later one,
    // so that the order cannot come from the time alone.
    await env.DB.prepare(
      "update memberships set created_at = created_at + 1000 where playbook_id = ? and user_id = ?",
    )
      .bind(playbookId, owner.id)
      .run();

    const response = await callApi(`/admin/playbooks/${playbookId}`, { as: operator });

    expect(response.status).toBe(200);
    const { playbook, members } = await response.json<AdminPlaybookResponse>();
    expect(playbook).toMatchObject({ id: playbookId, members: 2, viewLink: "off" });
    expect(members.map(({ userId, role }) => ({ userId, role }))).toEqual([
      { userId: owner.id, role: "owner" },
      { userId: editor.id, role: "editor" },
    ]);
  });

  it("answers 404 for an id no playbook has", async () => {
    const operator = await signInUnlockedOperator();

    const response = await callApi(`/admin/playbooks/${crypto.randomUUID()}`, { as: operator });

    expect(response.status).toBe(404);
  });
});
