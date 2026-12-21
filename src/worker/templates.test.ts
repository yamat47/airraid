import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  PlaybookResponse,
  PublishPlanResponse,
  TemplateConflictResponse,
  TemplateResponse,
} from "../shared/api";
import { callApi } from "./test-support/api";
import { seedPlay, seedPlaybook, seedTemplate } from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";

async function readTemplate(templateId: string) {
  return env.DB.prepare("select title, data, version from play_templates where id = ?")
    .bind(templateId)
    .first<{ title: string; data: string; version: number }>();
}

async function readTemplateTitles(playbookId: string) {
  const rows = await env.DB.prepare(
    "select title from play_templates where playbook_id = ? order by created_at, id",
  )
    .bind(playbookId)
    .all<{ title: string }>();
  return rows.results.map((row) => row.title);
}

const LONG_AGO = 1_000;

async function setUpdatedAt(playbookId: string, updatedAt: number) {
  await env.DB.prepare("update playbooks set updated_at = ? where id = ?")
    .bind(updatedAt, playbookId)
    .run();
}

async function readUpdatedAt(playbookId: string) {
  return env.DB.prepare("select updated_at from playbooks where id = ?")
    .bind(playbookId)
    .first<number>("updated_at");
}

async function readPlaybook(playbookId: string, as: TestUser): Promise<PlaybookResponse> {
  const response = await callApi(`/playbooks/${playbookId}`, { as });
  return response.json<PlaybookResponse>();
}

describe("POST /api/playbooks/:id/templates", () => {
  it("lets an editor make a template with a title and a diagram, at version 1", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/templates`, {
      as: editor,
      method: "POST",
      body: { title: "  Trips  ", data: { players: [1] } },
    });

    expect(response.status).toBe(201);
    const { template } = await response.json<TemplateResponse>();
    expect(template).toMatchObject({ playbookId, title: "Trips", version: 1 });
    expect(await readTemplate(template.id)).toEqual({
      title: "Trips",
      data: '{"players":[1]}',
      version: 1,
    });
  });

  it.each([
    ["the title is blank", { title: "   ", data: {} }],
    ["the diagram is missing", { title: "Trips" }],
    ["the diagram is null", { title: "Trips", data: null }],
  ])("answers 400 and makes no template when %s", async (_case, body) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/templates`, {
      as: owner,
      method: "POST",
      body,
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await readTemplateTitles(playbookId)).toEqual([]);
  });

  it("answers 404 and makes no template for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/templates`, {
      as: stranger,
      method: "POST",
      body: { title: "Trips", data: {} },
    });

    expect(response.status).toBe(404);
    expect(await readTemplateTitles(playbookId)).toEqual([]);
  });

  it("answers 401 without a session", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/templates`, {
      method: "POST",
      body: { title: "Trips", data: {} },
    });

    expect(response.status).toBe(401);
    expect(await readTemplateTitles(playbookId)).toEqual([]);
  });
});

describe("PATCH /api/templates/:id", () => {
  it("applies the change and increments the version when the version matches", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/templates/${templateId}`, {
      as: editor,
      method: "PATCH",
      body: { version: 1, title: "Trips Right", data: { players: [1] } },
    });

    expect(response.status).toBe(200);
    const { template } = await response.json<TemplateResponse>();
    expect(template).toMatchObject({ id: templateId, title: "Trips Right", version: 2 });
    expect(await readTemplate(templateId)).toEqual({
      title: "Trips Right",
      data: '{"players":[1]}',
      version: 2,
    });
  });

  it("keeps the diagram when the request leaves it out", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips", data: '{"players":[1]}' });

    const response = await callApi(`/templates/${templateId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, title: "Trips Right" },
    });

    expect(response.status).toBe(200);
    expect(await readTemplate(templateId)).toEqual({
      title: "Trips Right",
      data: '{"players":[1]}',
      version: 2,
    });
  });

  it("keeps the title when the request leaves it out", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/templates/${templateId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 1, data: { players: [1] } },
    });

    expect(response.status).toBe(200);
    expect(await readTemplate(templateId)).toEqual({
      title: "Trips",
      data: '{"players":[1]}',
      version: 2,
    });
  });

  it("answers 409 with the current row and leaves it unchanged when the version is stale", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips", version: 3 });

    const response = await callApi(`/templates/${templateId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 2, title: "Stale edit" },
    });

    expect(response.status).toBe(409);
    const conflict = await response.json<TemplateConflictResponse>();
    expect(conflict.error).toBe("version_conflict");
    expect(conflict.template).toMatchObject({ id: templateId, title: "Trips", version: 3 });
    expect(await readTemplate(templateId)).toMatchObject({ title: "Trips", version: 3 });
  });

  it.each([
    ["the title is blank", { version: 1, title: "   " }],
    ["the version is missing", { title: "Trips Right" }],
    ["the diagram is null", { version: 1, data: null }],
  ])("answers 400 and leaves the template unchanged when %s", async (_case, body) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/templates/${templateId}`, {
      as: owner,
      method: "PATCH",
      body,
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await readTemplate(templateId)).toMatchObject({ title: "Trips", version: 1 });
  });

  it("answers 404 to a signed-in user who is not a member of the template's playbook", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/templates/${templateId}`, {
      as: stranger,
      method: "PATCH",
      body: { version: 1, title: "Taken over" },
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readTemplate(templateId)).toMatchObject({ title: "Trips", version: 1 });
  });
});

describe("DELETE /api/templates/:id", () => {
  it("removes the template for good and keeps the other templates of the playbook", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const deleted = await seedTemplate({ playbookId, title: "Deleted", createdAt: 1 });
    await seedTemplate({ playbookId, title: "Kept", createdAt: 2 });

    const response = await callApi(`/templates/${deleted}`, { as: editor, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await readTemplateTitles(playbookId)).toEqual(["Kept"]);
  });

  it("answers 404 and keeps the template for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/templates/${templateId}`, { as: stranger, method: "DELETE" });

    expect(response.status).toBe(404);
    expect(await readTemplateTitles(playbookId)).toEqual(["Trips"]);
  });
});

describe("the template routes", () => {
  it.each([
    ["PATCH", { version: 1, title: "Taken over" }],
    ["DELETE", undefined],
  ] as const)("answer 401 without a session on %s", async (method, body) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/templates/${templateId}`, { method, body });

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
    expect(await readTemplate(templateId)).toMatchObject({ title: "Trips", version: 1 });
  });

  it.each([
    ["PATCH", { version: 1, title: "Nobody's" }],
    ["DELETE", undefined],
  ] as const)("answer 404 for a template that does not exist on %s", async (method, body) => {
    const coach = await signInUser("Coach");

    const response = await callApi(`/templates/${crypto.randomUUID()}`, {
      as: coach,
      method,
      body,
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("the playbook's updated time", () => {
  it.each([
    [
      "a template is added",
      (playbookId: string) => ({
        path: `/playbooks/${playbookId}/templates`,
        method: "POST" as const,
        body: { title: "Trips", data: {} },
      }),
    ],
    [
      "a template is saved",
      (_playbookId: string, templateId: string) => ({
        path: `/templates/${templateId}`,
        method: "PATCH" as const,
        body: { version: 1, title: "Trips Right" },
      }),
    ],
    [
      "a template is deleted",
      (_playbookId: string, templateId: string) => ({
        path: `/templates/${templateId}`,
        method: "DELETE" as const,
        body: undefined,
      }),
    ],
  ])("moves when %s", async (_case, request) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId });
    await setUpdatedAt(playbookId, LONG_AGO);
    const { path, method, body } = request(playbookId, templateId);

    const response = await callApi(path, { as: owner, method, body });

    expect(response.ok).toBe(true);
    expect(await readUpdatedAt(playbookId)).toBeGreaterThan(LONG_AGO);
  });

  it("stays when a save of a template loses to another editor's", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const templateId = await seedTemplate({ playbookId, version: 3 });
    await setUpdatedAt(playbookId, LONG_AGO);

    const response = await callApi(`/templates/${templateId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 2, title: "Stale edit" },
    });

    expect(response.status).toBe(409);
    expect(await readUpdatedAt(playbookId)).toBe(LONG_AGO);
  });
});

describe("the templates of a playbook", () => {
  it("are listed with the playbook in the order they were made", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const second = await seedTemplate({ playbookId, title: "Made second", createdAt: 2 });
    const first = await seedTemplate({ playbookId, title: "Made first", createdAt: 1 });

    const playbook = await readPlaybook(playbookId, owner);

    expect(playbook.templates.map((template) => template.id)).toEqual([first, second]);
  });

  it("are neither plays of the playbook nor part of what a publish takes", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    await seedTemplate({ playbookId, title: "Trips" });

    const playbook = await readPlaybook(playbookId, owner);
    const planResponse = await callApi(`/playbooks/${playbookId}/publish-plan`, { as: owner });

    expect(playbook.plays.map((play) => play.id)).toEqual([playId]);
    const plan = await planResponse.json<PublishPlanResponse>();
    expect(plan.plays.map((planned) => planned.play.id)).toEqual([playId]);
  });

  it("go with the playbook when its owner deletes it", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedTemplate({ playbookId, title: "Trips" });

    const response = await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await readTemplateTitles(playbookId)).toEqual([]);
  });
});
