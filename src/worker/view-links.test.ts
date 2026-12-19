import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { ApiErrorResponse, ViewLinkResponse, ViewSnapshotResponse } from "../shared/api";
import { callApi, callView } from "./test-support/api";
import { seedPlaybook } from "./test-support/playbooks";
import { signInUser } from "./test-support/users";
import { createViewLink, unlockCookieOf } from "./test-support/view-links";

async function readViewLinks(playbookId: string) {
  const rows = await env.DB.prepare(
    "select token, password_hash, revoked_at from view_links where playbook_id = ? order by rowid",
  )
    .bind(playbookId)
    .all<{ token: string; password_hash: string | null; revoked_at: number | null }>();
  return rows.results;
}

const ELEVEN_MINUTES_MS = 11 * 60 * 1000;

// Writes the row the unlock route counts in, as earlier attempts on the link would have left it.
async function seedUnlockAttempts(
  token: string,
  { count, windowStartedAt }: { readonly count: number; readonly windowStartedAt: number },
) {
  await env.DB.prepare(
    "insert into unlock_attempts (token, count, window_started_at) values (?, ?, ?)",
  )
    .bind(token, count, windowStartedAt)
    .run();
}

describe("the view link routes", () => {
  it.each([
    ["GET", "/view-link"],
    ["POST", "/view-link"],
    ["PATCH", "/view-link"],
    ["POST", "/view-link/regenerate"],
    ["DELETE", "/view-link"],
  ] as const)("answer 403 to an editor on %s %s", async (method, path) => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await createViewLink(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}${path}`, {
      as: editor,
      method,
      body: method === "GET" || method === "DELETE" ? undefined : { password: "fourth-down" },
    });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect(await readViewLinks(playbookId)).toHaveLength(1);
  });
});

describe("POST /api/playbooks/:id/view-link", () => {
  it("creates a link without a password", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "POST",
      body: {},
    });

    expect(response.status).toBe(201);
    const { viewLink } = await response.json<ViewLinkResponse>();
    expect(viewLink).toEqual({
      token: expect.stringMatching(/^[A-Za-z0-9_-]{32}$/),
      hasPassword: false,
    });
    expect(await readViewLinks(playbookId)).toEqual([
      { token: viewLink?.token, password_hash: null, revoked_at: null },
    ]);
  });

  it("answers the active link, with its password left alone, when a link exists", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const existing = await createViewLink(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "POST",
      body: { password: "fourth-down" },
    });

    expect(response.status).toBe(200);
    expect(await response.json<ViewLinkResponse>()).toEqual({ viewLink: existing });
    expect(await readViewLinks(playbookId)).toEqual([
      { token: existing.token, password_hash: null, revoked_at: null },
    ]);
  });

  it("answers one link to calls that arrive at the same time, and leaves one active row", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const responses = await Promise.all(
      [1, 2, 3].map(() =>
        callApi(`/playbooks/${playbookId}/view-link`, { as: owner, method: "POST", body: {} }),
      ),
    );

    const tokens = await Promise.all(
      responses.map(async (response) => (await response.json<ViewLinkResponse>()).viewLink?.token),
    );
    const active = (await readViewLinks(playbookId)).filter((row) => row.revoked_at === null);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 201]);
    expect(active.map((row) => row.token)).toEqual([tokens[0]]);
    expect(new Set(tokens).size).toBe(1);
  });

  it("stores a PBKDF2 hash of the password and never answers the password", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "POST",
      body: { password: "fourth-down" },
    });

    expect(response.status).toBe(201);
    expect(JSON.stringify(await response.json<ViewLinkResponse>())).not.toContain("fourth-down");
    const [row] = await readViewLinks(playbookId);
    expect(row?.password_hash).toMatch(/^pbkdf2-sha256\$\d+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(row?.password_hash).not.toContain("fourth-down");
  });
});

describe("GET /api/playbooks/:id/view-link", () => {
  it("answers null to the owner when no link is active", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/view-link`, { as: owner });

    expect(response.status).toBe(200);
    expect(await response.json<ViewLinkResponse>()).toEqual({ viewLink: null });
  });

  it("answers the active link's token and whether it has a password, and nothing else", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const response = await callApi(`/playbooks/${playbookId}/view-link`, { as: owner });

    expect(response.status).toBe(200);
    expect(await response.json<ViewLinkResponse>()).toEqual({
      viewLink: { token, hasPassword: true },
    });
  });
});

describe("PATCH /api/playbooks/:id/view-link", () => {
  it("sets a password on a link that had none, which locks the view page", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "PATCH",
      body: { password: "fourth-down" },
    });

    expect(await response.json<ViewLinkResponse>()).toEqual({
      viewLink: { token, hasPassword: true },
    });
    expect((await callView(`/${token}/snapshot.json`)).status).toBe(401);
  });

  it("clears the password with null, which opens the view page again", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "PATCH",
      body: { password: null },
    });

    expect(await response.json<ViewLinkResponse>()).toEqual({
      viewLink: { token, hasPassword: false },
    });
    expect((await callView(`/${token}/snapshot.json`)).status).toBe(200);
  });

  it("answers 404 when no link is active", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "PATCH",
      body: { password: "fourth-down" },
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("POST /api/playbooks/:id/view-link/regenerate", () => {
  it("issues a new token that keeps the password and stops the old token at the view routes", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const old = await createViewLink(owner, playbookId, "fourth-down");

    const response = await callApi(`/playbooks/${playbookId}/view-link/regenerate`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(201);
    const { viewLink } = await response.json<ViewLinkResponse>();
    expect(viewLink).toEqual({ token: expect.any(String), hasPassword: true });
    expect(viewLink?.token).not.toBe(old.token);
    expect(await readViewLinks(playbookId)).toMatchObject([
      { token: old.token, revoked_at: expect.any(Number) },
      { token: viewLink?.token, revoked_at: null },
    ]);
    expect((await callView(`/${old.token}/snapshot.json`)).status).toBe(404);
    expect((await callView(`/${viewLink?.token}/snapshot.json`)).status).toBe(401);
  });

  it("answers 404 and creates no link when none is active", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const revoked = await createViewLink(owner, playbookId, "fourth-down");
    await callApi(`/playbooks/${playbookId}/view-link`, { as: owner, method: "DELETE" });

    const response = await callApi(`/playbooks/${playbookId}/view-link/regenerate`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readViewLinks(playbookId)).toMatchObject([
      { token: revoked.token, revoked_at: expect.any(Number) },
    ]);
  });
});

describe("DELETE /api/playbooks/:id/view-link", () => {
  it("revokes the link so the token answers 404 like one that never existed", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId);

    const response = await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await readViewLinks(playbookId)).toMatchObject([
      { token, revoked_at: expect.any(Number) },
    ]);
    const revoked = await callView(`/${token}/snapshot.json`);
    const unknown = await callView("/no-such-token/snapshot.json");
    expect([revoked.status, unknown.status]).toEqual([404, 404]);
    expect(await revoked.json()).toEqual(await unknown.json());
  });
});

describe("POST /v/:token/unlock", () => {
  it("answers 401 to a wrong password and sets no cookie", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const response = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "third-down" },
    });

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "wrong_password" });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("answers 401 to any password when the stored hash is not base64", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    await env.DB.prepare("update view_links set password_hash = ? where token = ?")
      .bind("pbkdf2-sha256$20000$!!!$???", token)
      .run();

    const response = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "fourth-down" },
    });

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "wrong_password" });
  });

  it("sets a cookie for the right password that opens snapshot.json", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Week 1" });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const unlock = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "fourth-down" },
    });
    const withoutCookie = await callView(`/${token}/snapshot.json`);
    const withCookie = await callView(`/${token}/snapshot.json`, {
      cookie: unlockCookieOf(unlock),
    });

    expect(unlock.status).toBe(204);
    expect(unlock.headers.get("set-cookie")).toMatch(
      new RegExp(
        `^view_unlock=[A-Za-z0-9_-]+; Max-Age=\\d+; Path=/v/${token}; HttpOnly; Secure; SameSite=Lax$`,
      ),
    );
    expect(withoutCookie.status).toBe(401);
    expect(withCookie.status).toBe(200);
    expect(await withCookie.json<ViewSnapshotResponse>()).toEqual({
      title: "Week 1",
      snapshot: null,
    });
  });

  it("does not accept a cookie made for the previous password", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    const unlock = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "fourth-down" },
    });
    await callApi(`/playbooks/${playbookId}/view-link`, {
      as: owner,
      method: "PATCH",
      body: { password: "new-password" },
    });

    const response = await callView(`/${token}/snapshot.json`, {
      cookie: unlockCookieOf(unlock),
    });

    expect(response.status).toBe(401);
  });

  it("answers 401 to a made-up cookie, including one with multibyte characters", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const ascii = await callView(`/${token}/snapshot.json`, {
      cookie: `view_unlock=${"a".repeat(43)}`,
    });
    const multibyte = await callView(`/${token}/snapshot.json`, {
      cookie: `view_unlock=${"%C3%A9".repeat(43)}`,
    });

    expect([ascii.status, multibyte.status]).toEqual([401, 401]);
  });

  it("answers 429 after ten wrong passwords, even to the right one", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 10; attempt++) {
      const response = await callView(`/${token}/unlock`, {
        method: "POST",
        body: { password: `guess-${attempt}` },
      });
      statuses.push(response.status);
    }
    const limited = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "fourth-down" },
    });

    expect(statuses).toEqual(Array(10).fill(401));
    expect(limited.status).toBe(429);
    expect(await limited.json<ApiErrorResponse>()).toEqual({ error: "too_many_attempts" });
    expect(limited.headers.get("set-cookie")).toBeNull();
  });

  it("counts every wrong password of a burst, so ten of fifteen sent at once are checked", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");

    const responses = await Promise.all(
      Array.from({ length: 15 }, (_, attempt) =>
        callView(`/${token}/unlock`, { method: "POST", body: { password: `guess-${attempt}` } }),
      ),
    );

    const statuses = responses.map((response) => response.status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(10);
    expect(statuses.filter((status) => status === 429)).toHaveLength(5);
  });

  it("does not count the right password as one of the ten attempts", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    for (let attempt = 0; attempt < 9; attempt++) {
      await callView(`/${token}/unlock`, {
        method: "POST",
        body: { password: `guess-${attempt}` },
      });
    }
    await callView(`/${token}/unlock`, { method: "POST", body: { password: "fourth-down" } });

    const tenthWrong = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "third-down" },
    });

    expect(tenthWrong.status).toBe(401);
    expect(await tenthWrong.json<ApiErrorResponse>()).toEqual({ error: "wrong_password" });
  });

  it("accepts the right password again once the ten-minute window has passed", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    await seedUnlockAttempts(token, { count: 10, windowStartedAt: Date.now() - ELEVEN_MINUTES_MS });

    const response = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "fourth-down" },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toMatch(/^view_unlock=/);
  });

  it("starts a new window with the first wrong password after the old one has passed", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId, "fourth-down");
    const oldWindowStartedAt = Date.now() - ELEVEN_MINUTES_MS;
    await seedUnlockAttempts(token, { count: 10, windowStartedAt: oldWindowStartedAt });

    const response = await callView(`/${token}/unlock`, {
      method: "POST",
      body: { password: "third-down" },
    });

    expect(response.status).toBe(401);
    const row = await env.DB.prepare(
      "select count, window_started_at from unlock_attempts where token = ?",
    )
      .bind(token)
      .first<{ count: number; window_started_at: number }>();
    expect(row?.count).toBe(1);
    expect(row?.window_started_at).toBeGreaterThan(oldWindowStartedAt);
  });

  it("answers 404 for an unknown token without counting an attempt", async () => {
    const response = await callView("/no-such-token/unlock", {
      method: "POST",
      body: { password: "x" },
    });

    expect(response.status).toBe(404);
    const row = await env.DB.prepare("select count(*) as n from unlock_attempts where token = ?")
      .bind("no-such-token")
      .first<{ n: number }>();
    expect(row?.n).toBe(0);
  });
});
