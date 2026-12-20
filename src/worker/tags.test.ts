import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  PlaybookResponse,
  PlayTagsResponse,
  TagResponse,
} from "../shared/api";
import { callApi } from "./test-support/api";
import { seedPlay, seedPlaybook, seedTag } from "./test-support/playbooks";
import { signInUser } from "./test-support/users";

async function readTags(playbookId: string) {
  const rows = await env.DB.prepare(
    "select name, color from tags where playbook_id = ? order by created_at, id",
  )
    .bind(playbookId)
    .all<{ name: string; color: string }>();
  return rows.results;
}

async function readTagIdsOf(playId: string) {
  const rows = await env.DB.prepare("select tag_id from play_tags where play_id = ?")
    .bind(playId)
    .all<{ tag_id: string }>();
  return rows.results.map((row) => row.tag_id).sort();
}

describe("POST /api/playbooks/:id/tags", () => {
  it("lets an editor make a tag with a name and a color", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/tags`, {
      as: editor,
      method: "POST",
      body: { name: "  Trips  ", color: "blue" },
    });

    expect(response.status).toBe(201);
    const { tag } = await response.json<TagResponse>();
    expect(tag).toMatchObject({ playbookId, name: "Trips", color: "blue" });
    expect(await readTags(playbookId)).toEqual([{ name: "Trips", color: "blue" }]);
  });

  it.each([
    ["the playbook already has", "Trips"],
    ["differs from a tag of the playbook by case alone", "trips"],
  ])("answers 409 for a name that %s and makes no second tag", async (_case, name) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedTag({ playbookId, name: "Trips", color: "blue" });

    const response = await callApi(`/playbooks/${playbookId}/tags`, {
      as: owner,
      method: "POST",
      body: { name, color: "red" },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "tag_name_taken" });
    expect(await readTags(playbookId)).toEqual([{ name: "Trips", color: "blue" }]);
  });

  it("takes a name that another playbook uses", async () => {
    const owner = await signInUser("Owner");
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    await seedTag({ playbookId: otherPlaybookId, name: "Trips" });
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/tags`, {
      as: owner,
      method: "POST",
      body: { name: "Trips", color: "green" },
    });

    expect(response.status).toBe(201);
  });

  it.each([
    ["a blank name", { name: "   ", color: "blue" }],
    ["a name of 31 characters", { name: "a".repeat(31), color: "blue" }],
    ["a color that is not one of the eight", { name: "Trips", color: "#ff0000" }],
    ["no color", { name: "Trips" }],
  ])("answers 400 and makes no tag for %s", async (_description, body) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/tags`, {
      as: owner,
      method: "POST",
      body,
    });

    expect(response.status).toBe(400);
    expect(await readTags(playbookId)).toEqual([]);
  });

  it("answers 404 to a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/tags`, {
      as: stranger,
      method: "POST",
      body: { name: "Trips", color: "blue" },
    });

    expect(response.status).toBe(404);
    expect(await readTags(playbookId)).toEqual([]);
  });
});

describe("PATCH /api/tags/:id", () => {
  it("renames a tag and gives it another color", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "Trips", color: "blue" });

    const response = await callApi(`/tags/${tagId}`, {
      as: owner,
      method: "PATCH",
      body: { name: "Trips Rt", color: "teal" },
    });

    expect(response.status).toBe(200);
    const { tag } = await response.json<TagResponse>();
    expect(tag).toMatchObject({ id: tagId, name: "Trips Rt", color: "teal" });
    expect(await readTags(playbookId)).toEqual([{ name: "Trips Rt", color: "teal" }]);
  });

  it("keeps the name when only the color is sent, even though the tag itself holds that name", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "Trips", color: "blue" });

    const response = await callApi(`/tags/${tagId}`, {
      as: owner,
      method: "PATCH",
      body: { name: "Trips", color: "red" },
    });

    expect(response.status).toBe(200);
    expect(await readTags(playbookId)).toEqual([{ name: "Trips", color: "red" }]);
  });

  it("changes the case of a tag's own name", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "trips", color: "blue" });

    const response = await callApi(`/tags/${tagId}`, {
      as: owner,
      method: "PATCH",
      body: { name: "Trips" },
    });

    expect(response.status).toBe(200);
    expect(await readTags(playbookId)).toEqual([{ name: "Trips", color: "blue" }]);
  });

  it("answers 409 for the name of another tag of the playbook and changes nothing", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedTag({ playbookId, name: "Trips", color: "blue", createdAt: 1 });
    const tagId = await seedTag({ playbookId, name: "Bunch", color: "green", createdAt: 2 });

    const response = await callApi(`/tags/${tagId}`, {
      as: owner,
      method: "PATCH",
      body: { name: "Trips", color: "red" },
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "tag_name_taken" });
    expect(await readTags(playbookId)).toEqual([
      { name: "Trips", color: "blue" },
      { name: "Bunch", color: "green" },
    ]);
  });

  it("answers 400 to a body with neither a name nor a color", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "Trips" });

    const response = await callApi(`/tags/${tagId}`, { as: owner, method: "PATCH", body: {} });

    expect(response.status).toBe(400);
  });

  it("answers 404 and keeps the tag for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "Trips", color: "blue" });

    const response = await callApi(`/tags/${tagId}`, {
      as: stranger,
      method: "PATCH",
      body: { name: "Taken over" },
    });

    expect(response.status).toBe(404);
    expect(await readTags(playbookId)).toEqual([{ name: "Trips", color: "blue" }]);
  });
});

describe("DELETE /api/tags/:id", () => {
  it("deletes the tag and takes it off the plays that carried it", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const kept = await seedTag({ playbookId, name: "Trips", playIds: [playId] });
    const deleted = await seedTag({ playbookId, name: "Red zone", playIds: [playId] });

    const response = await callApi(`/tags/${deleted}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect((await readTags(playbookId)).map((tag) => tag.name)).toEqual(["Trips"]);
    expect(await readTagIdsOf(playId)).toEqual([kept]);
  });

  it("answers 404 and keeps the tag for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "Trips", color: "blue" });

    const response = await callApi(`/tags/${tagId}`, { as: stranger, method: "DELETE" });

    expect(response.status).toBe(404);
    expect(await readTags(playbookId)).toEqual([{ name: "Trips", color: "blue" }]);
  });
});

describe("PUT /api/plays/:id/tags", () => {
  it("replaces the tags of the play and answers them in the playbook's order", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, version: 3 });
    const first = await seedTag({ playbookId, name: "Trips", createdAt: 1 });
    const second = await seedTag({ playbookId, name: "3rd down", createdAt: 2 });
    await seedTag({ playbookId, name: "Taken off", createdAt: 3, playIds: [playId] });

    const response = await callApi(`/plays/${playId}/tags`, {
      as: editor,
      method: "PUT",
      body: { tagIds: [second, first] },
    });

    expect(response.status).toBe(200);
    expect(await response.json<PlayTagsResponse>()).toEqual({ tagIds: [first, second] });
    expect(await readTagIdsOf(playId)).toEqual([first, second].sort());
  });

  it("leaves the play's version alone, since the diagram was not saved", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, version: 3 });
    const tagId = await seedTag({ playbookId, name: "Trips" });

    await callApi(`/plays/${playId}/tags`, { as: owner, method: "PUT", body: { tagIds: [tagId] } });

    const row = await env.DB.prepare("select version from plays where id = ?").bind(playId).first();
    expect(row).toEqual({ version: 3 });
  });

  it("answers 400 for a tag of another playbook and leaves the play's tags as they were", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const own = await seedTag({ playbookId, name: "Trips", playIds: [playId] });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const foreign = await seedTag({ playbookId: otherPlaybookId, name: "Trips" });

    const response = await callApi(`/plays/${playId}/tags`, {
      as: owner,
      method: "PUT",
      body: { tagIds: [own, foreign] },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unknown_tag" });
    expect(await readTagIdsOf(playId)).toEqual([own]);
  });

  it("answers 400 when a tag is named twice", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const tagId = await seedTag({ playbookId, name: "Trips" });

    const response = await callApi(`/plays/${playId}/tags`, {
      as: owner,
      method: "PUT",
      body: { tagIds: [tagId, tagId] },
    });

    expect(response.status).toBe(400);
    expect(await readTagIdsOf(playId)).toEqual([]);
  });

  it("answers 404 and leaves the play's tags for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const tagId = await seedTag({ playbookId, name: "Trips", playIds: [playId] });

    const response = await callApi(`/plays/${playId}/tags`, {
      as: stranger,
      method: "PUT",
      body: { tagIds: [] },
    });

    expect(response.status).toBe(404);
    expect(await readTagIdsOf(playId)).toEqual([tagId]);
  });
});

describe("GET /api/playbooks/:id", () => {
  it("lists the playbook's tags in the order they were made, and the tags each play carries", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagged = await seedPlay({ playbookId, position: 0 });
    await seedPlay({ playbookId, position: 1 });
    const second = await seedTag({ playbookId, name: "3rd down", createdAt: 2, playIds: [tagged] });
    const first = await seedTag({ playbookId, name: "Trips", createdAt: 1, playIds: [tagged] });

    const response = await callApi(`/playbooks/${playbookId}`, { as: owner });

    const playbook = await response.json<PlaybookResponse>();
    expect(playbook.tags.map((tag) => tag.id)).toEqual([first, second]);
    expect(playbook.playTagIds).toEqual({ [tagged]: [first, second] });
  });
});
