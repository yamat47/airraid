import { createScheduledController, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  PlaybookResponse,
  PlayConflictResponse,
  PlayResponse,
  PlaysResponse,
} from "../shared/api";
import worker from "./index";
import { callApi } from "./test-support/api";
import { seedPlay, seedPlaybook } from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";

const DAY_MS = 24 * 60 * 60 * 1000;

async function readPlay(playId: string) {
  return env.DB.prepare("select title, notes, data, version from plays where id = ?")
    .bind(playId)
    .first<{ title: string; notes: string; data: string; version: number }>();
}

async function readDeletedAt(playId: string) {
  return env.DB.prepare("select deleted_at from plays where id = ?")
    .bind(playId)
    .first<number | null>("deleted_at");
}

async function readHidden(playId: string) {
  return env.DB.prepare("select hidden from plays where id = ?").bind(playId).first("hidden");
}

async function readPlaybook(playbookId: string, as: TestUser): Promise<PlaybookResponse> {
  const response = await callApi(`/playbooks/${playbookId}`, { as });
  return response.json<PlaybookResponse>();
}

describe("PATCH /api/plays/:id", () => {
  it("applies the change and increments the version when the version matches", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 1 });

    const response = await callApi(`/plays/${playId}`, {
      as: editor,
      method: "PATCH",
      body: { version: 1, title: "Mesh Right", notes: "Y motions", data: { players: [1] } },
    });

    expect(response.status).toBe(200);
    const { play } = await response.json<PlayResponse>();
    expect(play).toMatchObject({ id: playId, title: "Mesh Right", notes: "Y motions", version: 2 });
    expect(await readPlay(playId)).toEqual({
      title: "Mesh Right",
      notes: "Y motions",
      data: '{"players":[1]}',
      version: 2,
    });
  });

  it("keeps the title and the data when the request leaves them out", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, notes: "Y motions" },
    });

    expect(response.status).toBe(200);
    expect(await readPlay(playId)).toEqual({
      title: "Mesh",
      notes: "Y motions",
      data: "{}",
      version: 2,
    });
  });

  it.each([
    ["the title is blank", { version: 1, title: "   " }],
    ["the version is missing", { title: "Mesh Right" }],
    ["the version is zero", { version: 0, title: "Mesh Right" }],
    ["the version is not a whole number", { version: 1.5, title: "Mesh Right" }],
    ["the version is a string", { version: "1", title: "Mesh Right" }],
  ])("answers 400 and leaves the play unchanged when %s", async (_case, body) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, { as: owner, method: "PATCH", body });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh", version: 1 });
  });

  it("answers 409 with the current row and leaves it unchanged when the version is stale", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh", version: 3 });

    const response = await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 2, title: "Stale edit" },
    });

    expect(response.status).toBe(409);
    const conflict = await response.json<PlayConflictResponse>();
    expect(conflict.error).toBe("version_conflict");
    expect(conflict.play).toMatchObject({ id: playId, title: "Mesh", version: 3 });
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh", version: 3 });
  });

  it("answers 400 and leaves the play unchanged when the data is null", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, data: null },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await readPlay(playId)).toMatchObject({ data: "{}", version: 1 });
  });

  it("answers 404 to a signed-in user who is not a member of the play's playbook", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, {
      as: stranger,
      method: "PATCH",
      body: { version: 1, title: "Taken over" },
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh", version: 1 });
  });
});

describe("the play routes", () => {
  it.each([
    ["PATCH", { version: 1, title: "Taken over" }],
    ["DELETE", undefined],
  ] as const)("answer 401 without a session on %s", async (method, body) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, { method, body });

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh", version: 1 });
  });

  it.each([
    ["PATCH", { version: 1, title: "Nobody's" }],
    ["DELETE", undefined],
  ] as const)("answer 404 for a play that does not exist on %s", async (method, body) => {
    const coach = await signInUser("Coach");

    const response = await callApi(`/plays/${crypto.randomUUID()}`, { as: coach, method, body });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("DELETE /api/plays/:id", () => {
  it("takes the play out of the playbook and keeps it among the deleted plays", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const deleted = await seedPlay({ playbookId, position: 0, title: "Deleted" });
    const kept = await seedPlay({ playbookId, position: 1, title: "Kept" });
    const before = Date.now();

    const response = await callApi(`/plays/${deleted}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    const playbook = await readPlaybook(playbookId, owner);
    expect(playbook.plays.map((play) => play.id)).toEqual([kept]);
    expect(playbook.deletedPlays).toEqual([
      { id: deleted, title: "Deleted", deletedAt: expect.any(Number) },
    ]);
    expect(playbook.deletedPlays[0]?.deletedAt).toBeGreaterThanOrEqual(before);
  });

  it("answers 404 and keeps the play for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, { as: stranger, method: "DELETE" });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readDeletedAt(playId)).toBeNull();
  });
});

describe("a deleted play", () => {
  it("answers 404 to a save and keeps what it held", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({
      playbookId,
      position: 0,
      title: "Mesh",
      deletedAt: Date.now(),
    });

    const response = await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, title: "Saved too late" },
    });

    expect(response.status).toBe(404);
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh", version: 1 });
  });

  it("is listed for 30 days, the last deleted first", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const now = Date.now();
    const earlier = await seedPlay({
      playbookId,
      position: 0,
      title: "Deleted 29 days ago",
      deletedAt: now - 29 * DAY_MS,
    });
    const later = await seedPlay({
      playbookId,
      position: 1,
      title: "Deleted yesterday",
      deletedAt: now - DAY_MS,
    });
    await seedPlay({
      playbookId,
      position: 2,
      title: "Deleted 31 days ago",
      deletedAt: now - 31 * DAY_MS,
    });

    const playbook = await readPlaybook(playbookId, owner);

    expect(playbook.deletedPlays.map((play) => play.id)).toEqual([later, earlier]);
  });
});

describe("POST /api/deleted-plays/:id/restore", () => {
  it("puts the play back before the play that followed it, whatever the order is by now", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    // "Second" was deleted from between the two, and the two were then given the places 0 and 1.
    const first = await seedPlay({ playbookId, position: 0, title: "First" });
    const restored = await seedPlay({
      playbookId,
      position: 1,
      title: "Second",
      deletedAt: Date.now(),
    });
    const third = await seedPlay({ playbookId, position: 1, title: "Third" });

    const response = await callApi(`/deleted-plays/${restored}/restore`, {
      as: editor,
      method: "POST",
    });

    expect(response.status).toBe(200);
    const { plays } = await response.json<PlaysResponse>();
    expect(plays.map((play) => [play.id, play.position])).toEqual([
      [first, 0],
      [restored, 1],
      [third, 2],
    ]);
    expect((await readPlaybook(playbookId, owner)).deletedPlays).toEqual([]);
  });

  it("answers 404 for a play that is not deleted", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/deleted-plays/${playId}/restore`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(404);
  });

  it("answers 404 once the 30 days are over and leaves the play deleted", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const deletedAt = Date.now() - 31 * DAY_MS;
    const playId = await seedPlay({ playbookId, position: 0, deletedAt });

    const response = await callApi(`/deleted-plays/${playId}/restore`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(404);
    expect(await readDeletedAt(playId)).toBe(deletedAt);
  });

  it("answers 404 and leaves the play deleted for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const deletedAt = Date.now();
    const playId = await seedPlay({ playbookId, position: 0, deletedAt });

    const response = await callApi(`/deleted-plays/${playId}/restore`, {
      as: stranger,
      method: "POST",
    });

    expect(response.status).toBe(404);
    expect(await readDeletedAt(playId)).toBe(deletedAt);
  });
});

describe("DELETE /api/deleted-plays/:id", () => {
  it("removes a deleted play for good", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, deletedAt: Date.now() });

    const response = await callApi(`/deleted-plays/${playId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await readPlay(playId)).toBeNull();
  });

  it("answers 404 and removes nothing for a play that is in the playbook", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/deleted-plays/${playId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(404);
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh" });
  });
});

describe("the daily removal of deleted plays", () => {
  it("removes the plays deleted more than 30 days ago and keeps the rest", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const now = Date.now();
    const expired = await seedPlay({ playbookId, position: 0, deletedAt: now - 31 * DAY_MS });
    const restorable = await seedPlay({ playbookId, position: 1, deletedAt: now - 29 * DAY_MS });
    const inPlaybook = await seedPlay({ playbookId, position: 2 });

    await worker.scheduled(createScheduledController({ scheduledTime: now }), env);

    expect(await readPlay(expired)).toBeNull();
    expect(await readPlay(restorable)).not.toBeNull();
    expect(await readPlay(inPlaybook)).not.toBeNull();
  });
});

describe("PUT /api/plays/:id/hidden", () => {
  it("lets an editor hide a play without counting as a save of it", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, version: 3 });

    const response = await callApi(`/plays/${playId}/hidden`, {
      as: editor,
      method: "PUT",
      body: { hidden: true },
    });

    expect(response.status).toBe(200);
    const { play } = await response.json<PlayResponse>();
    expect(play).toMatchObject({ id: playId, hidden: true, version: 3 });
    expect(await readHidden(playId)).toBe(1);
  });

  it("shows a hidden play again", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, hidden: true });

    const response = await callApi(`/plays/${playId}/hidden`, {
      as: owner,
      method: "PUT",
      body: { hidden: false },
    });

    expect(response.status).toBe(200);
    expect(await readHidden(playId)).toBe(0);
  });

  it("answers 404 and leaves the play shown for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/plays/${playId}/hidden`, {
      as: stranger,
      method: "PUT",
      body: { hidden: true },
    });

    expect(response.status).toBe(404);
    expect(await readHidden(playId)).toBe(0);
  });
});
