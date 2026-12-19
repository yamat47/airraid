import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { ApiErrorResponse, PlayConflictResponse, PlayResponse } from "../shared/api";
import { callApi } from "./test-support/api";
import { seedPlay, seedPlaybook } from "./test-support/playbooks";
import { signInUser } from "./test-support/users";

async function readPlay(playId: string) {
  return env.DB.prepare("select title, notes, data, version from plays where id = ?")
    .bind(playId)
    .first<{ title: string; notes: string; data: string; version: number }>();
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
  it("removes the play and leaves the others", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const doomed = await seedPlay({ playbookId, position: 0, title: "Doomed" });
    const kept = await seedPlay({ playbookId, position: 1, title: "Kept" });

    const response = await callApi(`/plays/${doomed}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await readPlay(doomed)).toBeNull();
    expect(await readPlay(kept)).toMatchObject({ title: "Kept" });
  });

  it("answers 404 and keeps the play for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });

    const response = await callApi(`/plays/${playId}`, { as: stranger, method: "DELETE" });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readPlay(playId)).toMatchObject({ title: "Mesh" });
  });
});
