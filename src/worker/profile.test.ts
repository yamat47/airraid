import { env, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  HandleSuggestionsResponse,
  OwnedPlaybooksResponse,
  ProfileResponse,
} from "../shared/api";
import { TERMS_VERSION } from "../shared/terms";
import { callApi, callView } from "./test-support/api";
import {
  imageKeyOf,
  PNG_BYTES,
  seedInviteLink,
  seedPlay,
  seedPlaybook,
  seedTag,
  setDeletedAt,
} from "./test-support/playbooks";
import { agreeToTerms, signInUser, type TestUser } from "./test-support/users";
import { createViewLink } from "./test-support/view-links";

async function readUser(userId: string) {
  return env.DB.prepare("select handle, name from user where id = ?")
    .bind(userId)
    .first<{ handle: string | null; name: string }>();
}

async function readAgreements(userId: string) {
  const { results } = await env.DB.prepare(
    "select version, agreed_at as agreedAt from terms_agreements where user_id = ? order by version",
  )
    .bind(userId)
    .all<{ version: string; agreedAt: number }>();
  return results;
}

async function countPlaybooks(ids: readonly [string, string]): Promise<number | undefined> {
  const row = await env.DB.prepare("select count(*) as n from playbooks where id in (?, ?)")
    .bind(...ids)
    .first<{ n: number }>();
  return row?.n;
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
    const user = await signInUser("User");
    await seedGoogleAccount(user.id);

    const response = await callApi("/me", { as: user });

    expect(response.status).toBe(200);
    expect(await response.json<ProfileResponse>()).toEqual({
      profile: {
        id: user.id,
        handle: user.handle,
        name: "User",
        email: `${user.id}@example.com`,
        providers: ["google"],
        termsAgreement: "current",
      },
    });
  });

  it("answers that a user with no agreement on record agreed to no terms", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me", { as: newcomer });

    const { profile } = await response.json<ProfileResponse>();
    expect(profile.termsAgreement).toBe("none");
  });

  it("answers that a user who agreed only to terms since replaced agreed to earlier ones", async () => {
    const user = await signInUser("User", { hasProfile: false });
    await agreeToTerms(user.id, "2026-01-01");

    const response = await callApi("/me", { as: user });

    const { profile } = await response.json<ProfileResponse>();
    expect(profile.termsAgreement).toBe("earlier");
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

describe("POST /api/me/terms-agreement", () => {
  it("records when a user agreed to the terms in force, before they have a user ID", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });
    const before = Date.now();

    const response = await callApi("/me/terms-agreement", {
      as: newcomer,
      method: "POST",
      body: { version: TERMS_VERSION },
    });

    expect(response.status).toBe(200);
    const { profile } = await response.json<ProfileResponse>();
    expect(profile.termsAgreement).toBe("current");
    const [agreement, ...others] = await readAgreements(newcomer.id);
    expect(agreement?.version).toBe(TERMS_VERSION);
    expect(agreement?.agreedAt).toBeGreaterThanOrEqual(before);
    expect(others).toEqual([]);
  });

  it("keeps the time of the first agreement when the same terms are agreed to again", async () => {
    const user = await signInUser("User");
    const [first] = await readAgreements(user.id);

    const response = await callApi("/me/terms-agreement", {
      as: user,
      method: "POST",
      body: { version: TERMS_VERSION },
    });

    expect(response.status).toBe(200);
    expect(await readAgreements(user.id)).toEqual([first]);
  });

  it("keeps the agreement to earlier terms beside the agreement to the ones in force", async () => {
    const user = await signInUser("User", { hasProfile: false });
    await agreeToTerms(user.id, "2026-01-01");

    await callApi("/me/terms-agreement", {
      as: user,
      method: "POST",
      body: { version: TERMS_VERSION },
    });

    const versions = (await readAgreements(user.id)).map(({ version }) => version);
    expect(versions).toEqual(["2026-01-01", TERMS_VERSION]);
  });

  it("answers 409 and records nothing for terms that are not the ones in force", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me/terms-agreement", {
      as: newcomer,
      method: "POST",
      body: { version: "2026-01-01" },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "terms_changed" });
    expect(await readAgreements(newcomer.id)).toEqual([]);
  });
});

describe("GET /api/me/handle-suggestions", () => {
  it("answers three different user IDs, each a region, a play, and a number", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me/handle-suggestions", { as: newcomer });

    expect(response.status).toBe(200);
    const { handles } = await response.json<HandleSuggestionsResponse>();
    expect(new Set(handles).size).toBe(3);
    for (const handle of handles) expect(handle).toMatch(/^[a-z]+-[a-z]+-[1-9][0-9]?$/);
  });
});

async function suggestHandle(user: TestUser): Promise<string> {
  const response = await callApi("/me/handle-suggestions", { as: user });
  const { handles } = await response.json<HandleSuggestionsResponse>();
  const [handle] = handles;
  if (handle === undefined) throw new Error("no user ID was suggested");
  return handle;
}

describe("PUT /api/me", () => {
  it("gives a new user the suggested user ID they picked and the name they typed", async () => {
    const newcomer = await signInUser("Name from Google", { hasProfile: false });
    const handle = await suggestHandle(newcomer);

    const response = await callApi("/me", {
      as: newcomer,
      method: "PUT",
      body: { handle, name: "  Taro Yamaguchi  " },
    });

    expect(response.status).toBe(200);
    const { profile } = await response.json<ProfileResponse>();
    expect(profile).toMatchObject({ handle, name: "Taro Yamaguchi" });
    expect(await readUser(newcomer.id)).toEqual({ handle, name: "Taro Yamaguchi" });
  });

  it("answers 409 for a user ID another user took since it was suggested", async () => {
    const first = await signInUser("First", { hasProfile: false });
    const second = await signInUser("Second", { hasProfile: false });
    const handle = await suggestHandle(first);
    await callApi("/me", { as: first, method: "PUT", body: { handle, name: "First" } });

    const response = await callApi("/me", {
      as: second,
      method: "PUT",
      body: { handle, name: "Second renamed" },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "handle_taken" });
    expect(await readUser(second.id)).toEqual({ handle: null, name: "Second" });
  });

  it("changes the name of a user and leaves their user ID", async () => {
    const user = await signInUser("User");

    const response = await callApi("/me", {
      as: user,
      method: "PUT",
      body: { name: "Hanako Sato" },
    });

    expect(response.status).toBe(200);
    expect(await readUser(user.id)).toEqual({ handle: user.handle, name: "Hanako Sato" });
  });

  it("takes the user ID the user already holds as no change", async () => {
    const user = await signInUser("User");

    const response = await callApi("/me", {
      as: user,
      method: "PUT",
      body: { handle: user.handle, name: "Hanako Sato" },
    });

    expect(response.status).toBe(200);
    expect(await readUser(user.id)).toEqual({ handle: user.handle, name: "Hanako Sato" });
  });

  it("answers 409 to a user who has a user ID and asks for another one", async () => {
    const user = await signInUser("User");
    const handle = await suggestHandle(user);

    const response = await callApi("/me", {
      as: user,
      method: "PUT",
      body: { handle, name: "Hanako Sato" },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "handle_not_changeable" });
    expect(await readUser(user.id)).toEqual({ handle: user.handle, name: "User" });
  });

  it.each([
    ["the user typed", "taro-yamaguchi"],
    ["without a number", "seattle-mesh"],
    ["with a play that is not offered", "seattle-jet-12"],
    ["with a region of two words", "green-bay-mesh-12"],
    ["with an uppercase letter", "Seattle-mesh-12"],
    ["that ends in the number 0", "seattle-mesh-0"],
    ["that ends in a number of three digits", "seattle-mesh-100"],
    ["that ends in a number with a leading zero", "seattle-mesh-07"],
  ])("answers 400 for a user ID %s", async (_description, handle) => {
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
    const user = await signInUser("User");

    const response = await callApi("/me", {
      as: user,
      method: "PUT",
      body: { name: "   " },
    });

    expect(response.status).toBe(400);
    expect(await readUser(user.id)).toEqual({ handle: user.handle, name: "User" });
  });
});

describe("GET /api/me/owned-playbooks", () => {
  it("answers the playbooks the caller owns with the other members in them, and not the joined ones", async () => {
    const user = await signInUser("User");
    const first = await signInUser("First editor");
    const second = await signInUser("Second editor");
    const sharedId = await seedPlaybook({
      ownerId: user.id,
      title: "Shared",
      editorIds: [first.id, second.id],
    });
    const ownId = await seedPlaybook({ ownerId: user.id, title: "Mine alone" });
    await seedPlaybook({ ownerId: first.id, title: "Joined", editorIds: [user.id] });

    const response = await callApi("/me/owned-playbooks", { as: user });

    expect(response.status).toBe(200);
    expect(await response.json<OwnedPlaybooksResponse>()).toEqual({
      playbooks: [
        { id: ownId, title: "Mine alone", members: [] },
        {
          id: sharedId,
          title: "Shared",
          members: [
            { userId: first.id, name: "First editor", handle: first.handle },
            { userId: second.id, name: "Second editor", handle: second.handle },
          ],
        },
      ],
    });
  });

  it("answers a user who has not chosen a user ID", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me/owned-playbooks", { as: newcomer });

    expect(response.status).toBe(200);
    expect(await response.json<OwnedPlaybooksResponse>()).toEqual({ playbooks: [] });
  });
});

describe("DELETE /api/me", () => {
  it("deletes the user with their sessions, Google account, and agreement to the terms, and ends the session", async () => {
    const user = await signInUser("User");
    await seedGoogleAccount(user.id);

    const response = await callApi("/me", { as: user, method: "DELETE", body: { playbooks: [] } });

    expect(response.status).toBe(204);
    expect(await readUser(user.id)).toBeNull();
    const left = await env.DB.prepare(
      "select (select count(*) from session where user_id = ?1) + (select count(*) from account where user_id = ?1) + (select count(*) from terms_agreements where user_id = ?1) as n",
    )
      .bind(user.id)
      .first();
    expect(left).toEqual({ n: 0 });
    expect((await callApi("/me", { as: user })).status).toBe(401);
  });

  it("deletes every playbook the user owns, with their images and view links", async () => {
    const user = await signInUser("User");
    const editor = await signInUser("Editor");
    const sharedId = await seedPlaybook({ ownerId: user.id, editorIds: [editor.id] });
    const ownId = await seedPlaybook({ ownerId: user.id });
    const imageKeys = [sharedId, ownId].map((id) => imageKeyOf(id, crypto.randomUUID(), 1));
    for (const key of imageKeys) await env.SNAPSHOTS.put(key, PNG_BYTES);
    const { token } = await createViewLink(user, sharedId);

    const response = await callApi("/me", {
      as: user,
      method: "DELETE",
      body: {
        playbooks: [
          { id: sharedId, memberIds: [editor.id] },
          { id: ownId, memberIds: [] },
        ],
      },
    });

    expect(response.status).toBe(204);
    expect((await callApi(`/playbooks/${sharedId}`, { as: editor })).status).toBe(404);
    expect((await callView(`/${token}/snapshot.json`)).status).toBe(404);
    expect(await countPlaybooks([sharedId, ownId])).toBe(0);
    for (const key of imageKeys) expect(await env.SNAPSHOTS.head(key)).toBeNull();
  });

  it("removes a playbook the user deleted earlier with the account, without it being named", async () => {
    const user = await signInUser("User");
    const deletedId = await seedPlaybook({ ownerId: user.id });
    await setDeletedAt(deletedId, Date.now());

    const owned = await callApi("/me/owned-playbooks", { as: user });
    const response = await callApi("/me", { as: user, method: "DELETE", body: { playbooks: [] } });

    expect(await owned.json<OwnedPlaybooksResponse>()).toEqual({ playbooks: [] });
    expect(response.status).toBe(204);
    expect(await countPlaybooks([deletedId, deletedId])).toBe(0);
  });

  it("answers 409 and deletes nothing when a playbook the user owns is not named", async () => {
    const user = await signInUser("User");
    const namedId = await seedPlaybook({ ownerId: user.id });
    const unnamedId = await seedPlaybook({ ownerId: user.id });

    const response = await callApi("/me", {
      as: user,
      method: "DELETE",
      body: { playbooks: [{ id: namedId, memberIds: [] }] },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "playbooks_changed" });
    expect(await countPlaybooks([namedId, unnamedId])).toBe(2);
    expect(await readUser(user.id)).not.toBeNull();
  });

  it("answers 409 and deletes nothing when a user has joined a playbook since the caller saw it", async () => {
    const user = await signInUser("User");
    const joined = await signInUser("Joined");
    const sharedId = await seedPlaybook({ ownerId: user.id, editorIds: [joined.id] });

    const response = await callApi("/me", {
      as: user,
      method: "DELETE",
      body: { playbooks: [{ id: sharedId, memberIds: [] }] },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "playbooks_changed" });
    expect((await callApi(`/playbooks/${sharedId}`, { as: joined })).status).toBe(200);
    expect(await readUser(user.id)).not.toBeNull();
  });

  it("leaves a joined playbook with its plays and images, and takes the user off its members", async () => {
    const owner = await signInUser("Owner");
    const user = await signInUser("User");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [user.id] });
    const playId = await seedPlay({ playbookId, position: 0, title: "Smash" });
    const imageKey = imageKeyOf(playbookId, playId, 1);
    await env.SNAPSHOTS.put(imageKey, PNG_BYTES);

    const response = await callApi("/me", { as: user, method: "DELETE", body: { playbooks: [] } });

    expect(response.status).toBe(204);
    const members = await env.DB.prepare("select user_id from memberships where playbook_id = ?")
      .bind(playbookId)
      .all();
    expect(members.results).toEqual([{ user_id: owner.id }]);
    const play = await env.DB.prepare("select title from plays where id = ?").bind(playId).first();
    expect(play).toEqual({ title: "Smash" });
    expect(await env.SNAPSHOTS.head(imageKey)).not.toBeNull();
  });

  it("deletes the account of a user who has not chosen a user ID", async () => {
    const newcomer = await signInUser("Newcomer", { hasProfile: false });

    const response = await callApi("/me", {
      as: newcomer,
      method: "DELETE",
      body: { playbooks: [] },
    });

    expect(response.status).toBe(204);
    expect(await readUser(newcomer.id)).toBeNull();
  });

  it("answers 401 without a session", async () => {
    const response = await callApi("/me", { method: "DELETE" });

    expect(response.status).toBe(401);
  });
});

describe("POST /api/auth/update-user", () => {
  it("is closed, so a name is written by PUT /api/me alone", async () => {
    const user = await signInUser("User");

    // With the origin the app's own pages send, which Better Auth asks of a request that changes
    // something: without it the route would refuse for that reason and not for being closed.
    const response = await SELF.fetch("https://airraid.test/api/auth/update-user", {
      method: "POST",
      headers: {
        cookie: user.cookie,
        origin: new URL(env.BETTER_AUTH_URL).origin,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "C".repeat(500) }),
    });

    expect(response.status).toBe(404);
    expect(await readUser(user.id)).toEqual({ handle: user.handle, name: "User" });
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
