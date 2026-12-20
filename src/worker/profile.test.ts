import { env, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { ApiErrorResponse, ProfileResponse } from "../shared/api";
import { callApi } from "./test-support/api";
import { seedInviteLink, seedPlay, seedPlaybook, seedTag } from "./test-support/playbooks";
import { signInUser } from "./test-support/users";

async function readUser(userId: string) {
  return env.DB.prepare("select handle, name from user where id = ?")
    .bind(userId)
    .first<{ handle: string | null; name: string }>();
}

async function seedGoogleAccount(userId: string): Promise<void> {
  const now = Date.now();
  await env.DB.prepare(
    "insert into account (id, account_id, provider_id, user_id, created_at, updated_at) values (?, ?, 'google', ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), crypto.randomUUID(), userId, now, now)
    .run();
}

describe("GET /api/me", () => {
  it("answers the caller's user ID, name, email, and the providers they sign in with", async () => {
    const coach = await signInUser("Coach");
    await seedGoogleAccount(coach.id);

    const response = await callApi("/me", { as: coach });

    expect(response.status).toBe(200);
    expect(await response.json<ProfileResponse>()).toEqual({
      profile: {
        id: coach.id,
        handle: coach.handle,
        name: "Coach",
        email: `${coach.id}@example.com`,
        providers: ["google"],
      },
    });
  });

  it("answers a null user ID to a user who has not chosen one", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me", { as: newcomer });

    expect(response.status).toBe(200);
    const { profile } = await response.json<ProfileResponse>();
    expect(profile.handle).toBeNull();
  });

  it("answers 401 without a session", async () => {
    const response = await callApi("/me");

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
  });
});

describe("PUT /api/me", () => {
  it("gives a new user the user ID and the name they chose", async () => {
    const newcomer = await signInUser("Name from Google", { hasProfile: false });
    const handle = `coach-${newcomer.id.slice(0, 8)}`;

    const response = await callApi("/me", {
      as: newcomer,
      method: "PUT",
      body: { handle, name: "  Coach Yamaguchi  " },
    });

    expect(response.status).toBe(200);
    const { profile } = await response.json<ProfileResponse>();
    expect(profile).toMatchObject({ handle, name: "Coach Yamaguchi" });
    expect(await readUser(newcomer.id)).toEqual({ handle, name: "Coach Yamaguchi" });
  });

  it("answers 409 for a user ID another user holds and leaves the caller as they were", async () => {
    const holder = await signInUser("Holder");
    const caller = await signInUser("Caller");

    const response = await callApi("/me", {
      as: caller,
      method: "PUT",
      body: { handle: holder.handle, name: "Caller renamed" },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "handle_taken" });
    expect(await readUser(caller.id)).toEqual({ handle: caller.handle, name: "Caller" });
  });

  it("lets a user change the name and keep the user ID they already hold", async () => {
    const coach = await signInUser("Coach");

    const response = await callApi("/me", {
      as: coach,
      method: "PUT",
      body: { handle: coach.handle, name: "Head coach" },
    });

    expect(response.status).toBe(200);
    expect(await readUser(coach.id)).toEqual({ handle: coach.handle, name: "Head coach" });
  });

  it.each([
    ["an uppercase letter", "Coach"],
    ["two characters", "ab"],
    ["thirty-one characters", "a".repeat(31)],
    ["a leading hyphen", "-coach"],
    ["a space", "head coach"],
    ["a character outside ASCII", "コーチ"],
  ])("answers 400 for a user ID with %s", async (_description, handle) => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me", {
      as: newcomer,
      method: "PUT",
      body: { handle, name: "Newcomer" },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await readUser(newcomer.id)).toEqual({ handle: null, name: "Newcomer" });
  });

  it("answers 400 for a blank name", async () => {
    const coach = await signInUser("Coach");

    const response = await callApi("/me", {
      as: coach,
      method: "PUT",
      body: { handle: coach.handle, name: "   " },
    });

    expect(response.status).toBe(400);
    expect(await readUser(coach.id)).toEqual({ handle: coach.handle, name: "Coach" });
  });
});

describe("POST /api/auth/update-user", () => {
  it("is closed, so a name is written by PUT /api/me alone", async () => {
    const coach = await signInUser("Coach");

    // With the origin the app's own pages send, which Better Auth asks of a request that changes
    // something: without it the route would refuse for that reason and not for being closed.
    const response = await SELF.fetch("https://airraid.test/api/auth/update-user", {
      method: "POST",
      headers: {
        cookie: coach.cookie,
        origin: new URL(env.BETTER_AUTH_URL).origin,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "C".repeat(500) }),
    });

    expect(response.status).toBe(404);
    expect(await readUser(coach.id)).toEqual({ handle: coach.handle, name: "Coach" });
  });
});

describe("a user who has not chosen a user ID", () => {
  it("is answered 403 by the playbook routes", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/playbooks", {
      as: newcomer,
      method: "POST",
      body: { title: "Too early" },
    });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "profile_required" });
  });

  it("is answered 403 by the play routes, the play staying as it was", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer", { hasProfile: false });
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [newcomer.id] });
    const playId = await seedPlay({ playbookId, position: 0, title: "Smash" });

    const response = await callApi(`/plays/${playId}`, {
      as: newcomer,
      method: "PATCH",
      body: { version: 1, title: "Renamed" },
    });

    expect(response.status).toBe(403);
    const row = await env.DB.prepare("select title from plays where id = ?").bind(playId).first();
    expect(row).toEqual({ title: "Smash" });
  });

  it("is answered 403 by the tag routes, the tag staying as it was", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer", { hasProfile: false });
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [newcomer.id] });
    const tagId = await seedTag({ playbookId, name: "Trips" });

    const response = await callApi(`/tags/${tagId}`, {
      as: newcomer,
      method: "PATCH",
      body: { name: "Renamed" },
    });

    expect(response.status).toBe(403);
    const row = await env.DB.prepare("select name from tags where id = ?").bind(tagId).first();
    expect(row).toEqual({ name: "Trips" });
  });

  it("is answered 403 by the routes of the deleted plays, the play staying deleted", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer", { hasProfile: false });
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [newcomer.id] });
    const playId = await seedPlay({ playbookId, position: 0, deletedAt: Date.now() });

    const response = await callApi(`/deleted-plays/${playId}/restore`, {
      as: newcomer,
      method: "POST",
    });

    expect(response.status).toBe(403);
    const row = await env.DB.prepare("select deleted_at from plays where id = ?")
      .bind(playId)
      .first<{ deleted_at: number | null }>();
    expect(row?.deleted_at).not.toBeNull();
  });

  it("cannot join a playbook through an invite link yet", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer", { hasProfile: false });
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/join/${token}`, { as: newcomer, method: "POST" });

    expect(response.status).toBe(403);
    const membership = await env.DB.prepare(
      "select role from memberships where playbook_id = ? and user_id = ?",
    )
      .bind(playbookId, newcomer.id)
      .first();
    expect(membership).toBeNull();
  });
});
