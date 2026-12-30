import { createExecutionContext, createScheduledController, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  type ApiErrorResponse,
  PLAY_DATA_MAX_LENGTH,
  type PlaybookListResponse,
  type PlaybookResponse,
  type PlayResponse,
  type PlaysResponse,
  type RenamePlaybookResponse,
  type ViewSnapshotResponse,
} from "../shared/api";
import worker from "./index";
import { callApi, callView } from "./test-support/api";
import {
  imageKeyOf,
  LONG_AGO,
  PNG_BYTES,
  readUpdatedAt,
  seedInviteLink,
  seedPlay,
  seedPlaybook,
  seedSnapshot,
  setUpdatedAt,
} from "./test-support/playbooks";
import { signInUser } from "./test-support/users";
import { createViewLink } from "./test-support/view-links";

async function countRows(table: string, playbookId: string): Promise<number> {
  const column = table === "playbooks" ? "id" : "playbook_id";
  const row = await env.DB.prepare(`select count(*) as n from ${table} where ${column} = ?`)
    .bind(playbookId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

describe("GET /api/playbooks", () => {
  it("answers 401 without a session", async () => {
    const response = await callApi("/playbooks");

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
  });

  it("lists the playbooks the caller owns and the ones they joined, each with their role", async () => {
    const coach = await signInUser("Coach");
    const other = await signInUser("Other");
    await seedPlaybook({ ownerId: coach.id, title: "Mine" });
    await seedPlaybook({ ownerId: other.id, title: "Shared", editorIds: [coach.id] });
    await seedPlaybook({ ownerId: other.id, title: "Theirs" });

    const response = await callApi("/playbooks", { as: coach });

    expect(response.status).toBe(200);
    const { playbooks } = await response.json<PlaybookListResponse>();
    expect(
      playbooks
        .map(({ title, role }) => ({ title, role }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    ).toEqual([
      { title: "Mine", role: "owner" },
      { title: "Shared", role: "editor" },
    ]);
  });

  it("lists the playbook whose play was saved last before one renamed earlier", async () => {
    const coach = await signInUser("Coach");
    const drawnIn = await seedPlaybook({ ownerId: coach.id, title: "Drawn in today" });
    const renamed = await seedPlaybook({ ownerId: coach.id, title: "Renamed last week" });
    await setUpdatedAt(drawnIn, LONG_AGO);
    await setUpdatedAt(renamed, LONG_AGO + 1);
    const playId = await seedPlay({ playbookId: drawnIn, position: 0 });
    await callApi(`/plays/${playId}`, { as: coach, method: "PATCH", body: { version: 1 } });

    const response = await callApi("/playbooks", { as: coach });

    const { playbooks } = await response.json<PlaybookListResponse>();
    expect(playbooks.map(({ title }) => title)).toEqual(["Drawn in today", "Renamed last week"]);
  });
});

describe("the playbook's updated time", () => {
  it.each([
    [
      "a play is added",
      (playbookId: string) => ({
        path: `/playbooks/${playbookId}/plays`,
        method: "POST" as const,
        body: { title: "Mesh", data: {} },
      }),
    ],
    [
      "a play is saved",
      (_playbookId: string, [first]: readonly string[]) => ({
        path: `/plays/${first}`,
        method: "PATCH" as const,
        body: { version: 1, notes: "Y motions" },
      }),
    ],
    [
      "the plays are reordered",
      (playbookId: string, [first, second]: readonly string[]) => ({
        path: `/playbooks/${playbookId}/play-order`,
        method: "PUT" as const,
        body: { playIds: [second, first] },
      }),
    ],
    [
      "a play is deleted",
      (_playbookId: string, [first]: readonly string[]) => ({
        path: `/plays/${first}`,
        method: "DELETE" as const,
        body: undefined,
      }),
    ],
  ])("moves when %s", async (_case, request) => {
    const editor = await signInUser("Editor");
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playIds = [
      await seedPlay({ playbookId, position: 0 }),
      await seedPlay({ playbookId, position: 1 }),
    ];
    await setUpdatedAt(playbookId, LONG_AGO);
    const { path, method, body } = request(playbookId, playIds);

    const response = await callApi(path, { as: editor, method, body });

    expect(response.ok).toBe(true);
    expect(await readUpdatedAt(playbookId)).toBeGreaterThan(LONG_AGO);
  });

  it("stays when a save loses to another editor's", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0, version: 3 });
    await setUpdatedAt(playbookId, LONG_AGO);

    const response = await callApi(`/plays/${playId}`, {
      as: owner,
      method: "PATCH",
      body: { version: 2, notes: "Stale edit" },
    });

    expect(response.status).toBe(409);
    expect(await readUpdatedAt(playbookId)).toBe(LONG_AGO);
  });
});

describe("POST /api/playbooks", () => {
  it("creates the playbook with the caller as its owner", async () => {
    const coach = await signInUser("Coach");

    const response = await callApi("/playbooks", {
      as: coach,
      method: "POST",
      body: { title: "Week 1" },
    });

    expect(response.status).toBe(201);
    const { playbook, role, plays } = await response.json<PlaybookResponse>();
    expect(playbook).toMatchObject({ title: "Week 1", ownerId: coach.id });
    expect(role).toBe("owner");
    expect(plays).toEqual([]);
    const membership = await env.DB.prepare(
      "select role from memberships where playbook_id = ? and user_id = ?",
    )
      .bind(playbook.id, coach.id)
      .first<{ role: string }>();
    expect(membership?.role).toBe("owner");
  });

  it("answers 400 when the title is blank", async () => {
    const coach = await signInUser("Coach");

    const response = await callApi("/playbooks", {
      as: coach,
      method: "POST",
      body: { title: "   " },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
  });

  it("gives the playbook a code of six consonants, which the list answers too", async () => {
    const coach = await signInUser("Coach");

    const response = await callApi("/playbooks", {
      as: coach,
      method: "POST",
      body: { title: "Week 1" },
    });

    const { playbook } = await response.json<PlaybookResponse>();
    expect(playbook.code).toMatch(/^[BCDFGHJKMNPQRSTVWXYZ]{6}$/);
    const list = await callApi("/playbooks", { as: coach });
    const { playbooks } = await list.json<PlaybookListResponse>();
    expect(playbooks.map(({ code }) => code)).toEqual([playbook.code]);
  });
});

describe("the daily naming of playbooks that have no code", () => {
  it("gives a code to a playbook without one and leaves the code another has", async () => {
    const owner = await signInUser("Owner");
    const withoutCode = await seedPlaybook({ ownerId: owner.id });
    const withCode = await seedPlaybook({ ownerId: owner.id, code: `Q${withoutCode.slice(0, 8)}` });

    await worker.scheduled(
      createScheduledController({ scheduledTime: Date.now() }),
      env,
      createExecutionContext(),
    );

    const list = await callApi("/playbooks", { as: owner });
    const { playbooks } = await list.json<PlaybookListResponse>();
    const codeOf = (id: string) => playbooks.find((playbook) => playbook.id === id)?.code;
    expect(codeOf(withoutCode)).toMatch(/^[BCDFGHJKMNPQRSTVWXYZ]{6}$/);
    expect(codeOf(withCode)).toBe(`Q${withoutCode.slice(0, 8)}`);
  });
});

describe("a request body that is not JSON", () => {
  it("answers 400 invalid_json", async () => {
    const coach = await signInUser("Coach");

    const response = await callApi("/playbooks", { as: coach, method: "POST" });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_json" });
  });
});

describe("GET /api/playbooks/:id", () => {
  it("returns the playbook with its plays in position order", async () => {
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: coach.id, title: "Week 1" });
    await seedPlay({ playbookId, position: 1, title: "Second" });
    await seedPlay({ playbookId, position: 0, title: "First" });
    await seedPlay({ playbookId, position: 2, title: "Third" });

    const response = await callApi(`/playbooks/${playbookId}`, { as: coach });

    expect(response.status).toBe(200);
    const { playbook, role, plays } = await response.json<PlaybookResponse>();
    expect(playbook.title).toBe("Week 1");
    expect(role).toBe("owner");
    expect(plays.map((play) => play.title)).toEqual(["First", "Second", "Third"]);
  });

  it("answers 404 to a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}`, { as: stranger });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("PATCH /api/playbooks/:id", () => {
  it("lets the owner rename the playbook and answers the row with the trimmed title", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Week 3" });

    const response = await callApi(`/playbooks/${playbookId}`, {
      as: owner,
      method: "PATCH",
      body: { title: "  Week 3 vs Riverside " },
    });

    expect(response.status).toBe(200);
    expect(await response.json<RenamePlaybookResponse>()).toMatchObject({
      playbook: { id: playbookId, title: "Week 3 vs Riverside" },
    });
    const row = await env.DB.prepare("select title from playbooks where id = ?")
      .bind(playbookId)
      .first<{ title: string }>();
    expect(row?.title).toBe("Week 3 vs Riverside");
  });

  it("answers 403 to an editor and keeps the title", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      title: "Week 3",
      editorIds: [editor.id],
    });

    const response = await callApi(`/playbooks/${playbookId}`, {
      as: editor,
      method: "PATCH",
      body: { title: "Renamed by an editor" },
    });

    expect(response.status).toBe(403);
    const row = await env.DB.prepare("select title from playbooks where id = ?")
      .bind(playbookId)
      .first<{ title: string }>();
    expect(row?.title).toBe("Week 3");
  });

  it("answers 400 to a blank title", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Week 3" });

    const response = await callApi(`/playbooks/${playbookId}`, {
      as: owner,
      method: "PATCH",
      body: { title: "   " },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
  });

  it("shows the new title on the view page without a publish", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Week 3" });
    const { token } = await createViewLink(owner, playbookId);

    await callApi(`/playbooks/${playbookId}`, {
      as: owner,
      method: "PATCH",
      body: { title: "Week 3 vs Riverside" },
    });
    const view = await callView(`/${token}/snapshot.json`);

    expect(await view.json<ViewSnapshotResponse>()).toEqual({
      title: "Week 3 vs Riverside",
      snapshot: null,
    });
  });
});

describe("DELETE /api/playbooks/:id", () => {
  it("lets the owner delete the playbook together with its plays and memberships", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await countRows("playbooks", playbookId)).toBe(0);
    expect(await countRows("plays", playbookId)).toBe(0);
    expect(await countRows("memberships", playbookId)).toBe(0);
  });

  it("deletes the published images of the playbook and leaves those of other playbooks", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const imageKey = imageKeyOf(playbookId, crypto.randomUUID(), 1);
    const otherImageKey = imageKeyOf(otherPlaybookId, crypto.randomUUID(), 1);
    await env.SNAPSHOTS.put(imageKey, PNG_BYTES);
    await env.SNAPSHOTS.put(otherImageKey, PNG_BYTES);

    const response = await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await env.SNAPSHOTS.head(imageKey)).toBeNull();
    expect(await env.SNAPSHOTS.head(otherImageKey)).not.toBeNull();
  });

  it("deletes the view link, the invite link, and the snapshot with the playbook", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId);
    await seedInviteLink({ playbookId });
    await seedSnapshot({ playbookId, items: [] });

    const response = await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect(await countRows("view_links", playbookId)).toBe(0);
    expect(await countRows("invite_links", playbookId)).toBe(0);
    expect(await countRows("snapshots", playbookId)).toBe(0);
    expect((await callView(`/${token}/snapshot.json`)).status).toBe(404);
  });

  it("answers 403 to an editor and keeps the playbook", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}`, { as: editor, method: "DELETE" });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect(await countRows("playbooks", playbookId)).toBe(1);
  });
});

describe("POST /api/playbooks/:id/plays", () => {
  it("lets an editor add a play after the last one, at version 1", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/playbooks/${playbookId}/plays`, {
      as: editor,
      method: "POST",
      body: { title: "Mesh", data: { players: [] } },
    });

    expect(response.status).toBe(201);
    const { play } = await response.json<PlayResponse>();
    expect(play).toMatchObject({
      playbookId,
      title: "Mesh",
      notes: "",
      position: 1,
      version: 1,
      data: { players: [] },
    });
    const row = await env.DB.prepare("select position, data from plays where id = ?")
      .bind(play.id)
      .first<{ position: number; data: string }>();
    expect(row).toEqual({ position: 1, data: '{"players":[]}' });
  });

  it("gives plays added at the same moment places of their own", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedPlay({ playbookId, position: 0 });

    const responses = await Promise.all(
      ["Mesh", "Smash", "Stick"].map((title) =>
        callApi(`/playbooks/${playbookId}/plays`, {
          as: owner,
          method: "POST",
          body: { title, data: {} },
        }),
      ),
    );

    const answered = await Promise.all(
      responses.map(async (response) => (await response.json<PlayResponse>()).play.position),
    );
    const rows = await env.DB.prepare(
      "select position from plays where playbook_id = ? order by position",
    )
      .bind(playbookId)
      .all<{ position: number }>();
    expect(answered.sort()).toEqual([1, 2, 3]);
    expect(rows.results.map((row) => row.position)).toEqual([0, 1, 2, 3]);
  });

  it("answers 404 to a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/plays`, {
      as: stranger,
      method: "POST",
      body: { title: "Mesh", data: {} },
    });

    expect(response.status).toBe(404);
    expect(await countRows("plays", playbookId)).toBe(0);
  });

  it("answers 400 and stores nothing when the data is longer than the limit", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/plays`, {
      as: owner,
      method: "POST",
      body: { title: "Mesh", data: { routes: "x".repeat(PLAY_DATA_MAX_LENGTH) } },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await countRows("plays", playbookId)).toBe(0);
  });

  it("answers 400 and stores nothing when the data is null", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/plays`, {
      as: owner,
      method: "POST",
      body: { title: "Mesh", data: null },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect(await countRows("plays", playbookId)).toBe(0);
  });
});

describe("PUT /api/playbooks/:id/play-order", () => {
  it("stores the new order of the plays", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const first = await seedPlay({ playbookId, position: 0, title: "First" });
    const second = await seedPlay({ playbookId, position: 1, title: "Second" });
    const third = await seedPlay({ playbookId, position: 2, title: "Third" });

    const response = await callApi(`/playbooks/${playbookId}/play-order`, {
      as: owner,
      method: "PUT",
      body: { playIds: [third, first, second] },
    });

    expect(response.status).toBe(200);
    const { plays } = await response.json<PlaysResponse>();
    expect(plays.map((play) => [play.title, play.position])).toEqual([
      ["Third", 0],
      ["First", 1],
      ["Second", 2],
    ]);
    const rows = await env.DB.prepare(
      "select title from plays where playbook_id = ? order by position",
    )
      .bind(playbookId)
      .all<{ title: string }>();
    expect(rows.results.map((row) => row.title)).toEqual(["Third", "First", "Second"]);
  });

  it.each([
    ["a play is missing", (first: string) => [first]],
    ["an id is repeated", (first: string) => [first, first]],
    ["an id belongs to another playbook", (first: string, foreign: string) => [first, foreign]],
  ])("answers 400 and changes nothing when %s", async (_case, requestedIds) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const first = await seedPlay({ playbookId, position: 0, title: "First" });
    await seedPlay({ playbookId, position: 1, title: "Second" });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const foreign = await seedPlay({ playbookId: otherPlaybookId, position: 7, title: "Foreign" });

    const response = await callApi(`/playbooks/${playbookId}/play-order`, {
      as: owner,
      method: "PUT",
      body: { playIds: requestedIds(first, foreign) },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "play_ids_mismatch" });
    const rows = await env.DB.prepare(
      "select title, position from plays where playbook_id in (?, ?) order by title",
    )
      .bind(playbookId, otherPlaybookId)
      .all<{ title: string; position: number }>();
    expect(rows.results).toEqual([
      { title: "First", position: 0 },
      { title: "Foreign", position: 7 },
      { title: "Second", position: 1 },
    ]);
  });

  it("orders the plays of the playbook without naming a deleted one", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const first = await seedPlay({ playbookId, position: 0 });
    await seedPlay({ playbookId, position: 1, deletedAt: Date.now() });
    const last = await seedPlay({ playbookId, position: 2 });

    const response = await callApi(`/playbooks/${playbookId}/play-order`, {
      as: owner,
      method: "PUT",
      body: { playIds: [last, first] },
    });

    expect(response.status).toBe(200);
    const { plays } = await response.json<PlaysResponse>();
    expect(plays.map((play) => play.id)).toEqual([last, first]);
  });

  it("answers 404 and changes nothing for a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const first = await seedPlay({ playbookId, position: 0, title: "First" });
    const second = await seedPlay({ playbookId, position: 1, title: "Second" });

    const response = await callApi(`/playbooks/${playbookId}/play-order`, {
      as: stranger,
      method: "PUT",
      body: { playIds: [second, first] },
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    const rows = await env.DB.prepare(
      "select title from plays where playbook_id = ? order by position",
    )
      .bind(playbookId)
      .all<{ title: string }>();
    expect(rows.results.map((row) => row.title)).toEqual(["First", "Second"]);
  });
});
