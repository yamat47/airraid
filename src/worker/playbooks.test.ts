import { createExecutionContext, createScheduledController, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  type ApiErrorResponse,
  type DuplicatePlaybookResponse,
  PLAY_DATA_MAX_LENGTH,
  PLAYBOOK_TITLE_MAX_LENGTH,
  type PlaybookEventsResponse,
  type PlaybookListResponse,
  type PlaybookResponse,
  type PlayResponse,
  type PlaysResponse,
  type RenamePlaybookResponse,
  type RestorePlaybookResponse,
  STARTING_PLAYS_MAX,
  type ViewSnapshotResponse,
} from "../shared/api";
import worker from "./index";
import { callApi, callView } from "./test-support/api";
import {
  imageKeyOf,
  LONG_AGO,
  PNG_BYTES,
  readPlaybook,
  readUpdatedAt,
  seedInviteLink,
  seedPlay,
  seedPlaybook,
  seedSnapshot,
  seedTag,
  seedTemplate,
  setDeletedAt,
  setUpdatedAt,
} from "./test-support/playbooks";
import { signInUser } from "./test-support/users";
import { createViewLink } from "./test-support/view-links";

const DAY_MS = 24 * 60 * 60 * 1000;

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
    const user = await signInUser("User");
    const other = await signInUser("Other");
    await seedPlaybook({ ownerId: user.id, title: "Mine" });
    await seedPlaybook({ ownerId: other.id, title: "Shared", editorIds: [user.id] });
    await seedPlaybook({ ownerId: other.id, title: "Theirs" });

    const response = await callApi("/playbooks", { as: user });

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

  it("lists each playbook with its owner and the number of plays that are in it", async () => {
    const user = await signInUser("User");
    const head = await signInUser("Head");
    const playbookId = await seedPlaybook({ ownerId: head.id, editorIds: [user.id] });
    await seedPlay({ playbookId, position: 0 });
    await seedPlay({ playbookId, position: 1, hidden: true });
    await seedPlay({ playbookId, position: 2, deletedAt: Date.now() });

    const response = await callApi("/playbooks", { as: user });

    const { playbooks } = await response.json<PlaybookListResponse>();
    expect(playbooks).toEqual([
      expect.objectContaining({
        id: playbookId,
        owner: { name: "Head", handle: head.handle },
        playCount: 2,
      }),
    ]);
  });

  it("lists each playbook with when it was published, null while it never was", async () => {
    const user = await signInUser("User");
    const published = await seedPlaybook({ ownerId: user.id, title: "Published" });
    await seedPlaybook({ ownerId: user.id, title: "Draft" });
    await seedSnapshot({ playbookId: published, items: [] });
    const snapshot = await env.DB.prepare(
      "select published_at from snapshots where playbook_id = ?",
    )
      .bind(published)
      .first<{ published_at: number }>();

    const response = await callApi("/playbooks", { as: user });

    const { playbooks } = await response.json<PlaybookListResponse>();
    const publishedAtOf = (title: string) =>
      playbooks.find((playbook) => playbook.title === title)?.publishedAt;
    expect(publishedAtOf("Published")).toBe(snapshot?.published_at);
    expect(publishedAtOf("Draft")).toBeNull();
  });

  it("lists the playbook whose play was saved last before one renamed earlier", async () => {
    const user = await signInUser("User");
    const drawnIn = await seedPlaybook({ ownerId: user.id, title: "Drawn in today" });
    const renamed = await seedPlaybook({ ownerId: user.id, title: "Renamed last week" });
    await setUpdatedAt(drawnIn, LONG_AGO);
    await setUpdatedAt(renamed, LONG_AGO + 1);
    const playId = await seedPlay({ playbookId: drawnIn, position: 0 });
    await callApi(`/plays/${playId}`, { as: user, method: "PATCH", body: { version: 1 } });

    const response = await callApi("/playbooks", { as: user });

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
    const user = await signInUser("User");

    const response = await callApi("/playbooks", {
      as: user,
      method: "POST",
      body: { title: "Week 1" },
    });

    expect(response.status).toBe(201);
    const { playbook, role, plays } = await response.json<PlaybookResponse>();
    expect(playbook).toMatchObject({ title: "Week 1", ownerId: user.id });
    expect(role).toBe("owner");
    expect(plays).toEqual([]);
    const membership = await env.DB.prepare(
      "select role from memberships where playbook_id = ? and user_id = ?",
    )
      .bind(playbook.id, user.id)
      .first<{ role: string }>();
    expect(membership?.role).toBe("owner");
  });

  it("answers 400 when the title is blank", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", {
      as: user,
      method: "POST",
      body: { title: "   " },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
  });

  it("gives the playbook a code of six consonants, which the list answers too", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", {
      as: user,
      method: "POST",
      body: { title: "Week 1" },
    });

    const { playbook } = await response.json<PlaybookResponse>();
    expect(playbook.code).toMatch(/^[BCDFGHJKMNPQRSTVWXYZ]{6}$/);
    const list = await callApi("/playbooks", { as: user });
    const { playbooks } = await list.json<PlaybookListResponse>();
    expect(playbooks.map(({ code }) => code)).toEqual([playbook.code]);
  });
});

describe("POST /api/playbooks with what the playbook starts with", () => {
  const START = {
    title: "Sample",
    templates: [
      { title: "Pro", data: { formation: "pro" } },
      { title: "Trips", data: { formation: "trips" } },
      { title: "Empty", data: { formation: "empty" } },
    ],
    tags: [
      { name: "Run", color: "green" },
      { name: "Pass", color: "blue" },
      { name: "Screen", color: "teal" },
    ],
    plays: [
      { title: "Power", notes: "Follow the guard.", data: { call: "power" }, tags: ["Run"] },
      { title: "Tunnel", data: { call: "tunnel" }, hidden: true, tags: ["Screen", "Pass"] },
      { title: "Draw", data: { call: "draw" } },
    ],
  };

  it("answers the templates, the tags, and the plays in the order of the request, as a later read does", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", { as: user, method: "POST", body: START });

    expect(response.status).toBe(201);
    const created = await response.json<PlaybookResponse>();
    expect(created.templates.map(({ title }) => title)).toEqual(["Pro", "Trips", "Empty"]);
    expect(created.tags.map(({ name }) => name)).toEqual(["Run", "Pass", "Screen"]);
    expect(
      created.plays.map(({ title, notes, data, hidden, position, version, updatedBy }) => ({
        title,
        notes,
        data,
        hidden,
        position,
        version,
        updatedBy,
      })),
    ).toEqual([
      {
        title: "Power",
        notes: "Follow the guard.",
        data: { call: "power" },
        hidden: false,
        position: 0,
        version: 1,
        updatedBy: user.id,
      },
      {
        title: "Tunnel",
        notes: "",
        data: { call: "tunnel" },
        hidden: true,
        position: 1,
        version: 1,
        updatedBy: user.id,
      },
      {
        title: "Draw",
        notes: "",
        data: { call: "draw" },
        hidden: false,
        position: 2,
        version: 1,
        updatedBy: user.id,
      },
    ]);
    const read = await callApi(`/playbooks/${created.playbook.id}`, { as: user });
    expect(await read.json<PlaybookResponse>()).toEqual(created);
  });

  it("gives each play the tags it names, listed in the playbook's order", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", { as: user, method: "POST", body: START });

    const { plays, tags, playTagIds } = await response.json<PlaybookResponse>();
    const namesOf = (title: string) => {
      const play = plays.find((candidate) => candidate.title === title);
      const tagIds = play === undefined ? undefined : playTagIds[play.id];
      return tagIds?.map((tagId) => tags.find((tag) => tag.id === tagId)?.name);
    };
    expect(namesOf("Power")).toEqual(["Run"]);
    expect(namesOf("Tunnel")).toEqual(["Pass", "Screen"]);
    expect(namesOf("Draw")).toBeUndefined();
  });

  it("records that the playbook was created and nothing about what it started with", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", { as: user, method: "POST", body: START });

    const { playbook } = await response.json<PlaybookResponse>();
    const record = await callApi(`/playbooks/${playbook.id}/events`, { as: user });
    const { events } = await record.json<PlaybookEventsResponse>();
    expect(events.map(({ action }) => action)).toEqual(["playbook.created"]);
  });

  it("answers 400 and creates no playbook when a play names a tag the request does not hold", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", {
      as: user,
      method: "POST",
      body: { ...START, plays: [{ title: "Power", data: {}, tags: ["Blitz"] }] },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    const list = await callApi("/playbooks", { as: user });
    expect((await list.json<PlaybookListResponse>()).playbooks).toEqual([]);
  });

  it("answers 400 when two tags have one name, whatever its case", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", {
      as: user,
      method: "POST",
      body: {
        title: "Sample",
        tags: [
          { name: "Run", color: "green" },
          { name: "run", color: "blue" },
        ],
      },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
  });

  it("answers 400 to more plays than a playbook starts with", async () => {
    const user = await signInUser("User");

    const response = await callApi("/playbooks", {
      as: user,
      method: "POST",
      body: {
        title: "Sample",
        plays: Array.from({ length: STARTING_PLAYS_MAX + 1 }, () => ({ title: "Play", data: {} })),
      },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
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
    const user = await signInUser("User");

    const response = await callApi("/playbooks", { as: user, method: "POST" });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_json" });
  });
});

describe("GET /api/playbooks/:id", () => {
  it("returns the playbook with its plays in position order", async () => {
    const user = await signInUser("User");
    const playbookId = await seedPlaybook({ ownerId: user.id, title: "Week 1" });
    await seedPlay({ playbookId, position: 1, title: "Second" });
    await seedPlay({ playbookId, position: 0, title: "First" });
    await seedPlay({ playbookId, position: 2, title: "Third" });

    const response = await callApi(`/playbooks/${playbookId}`, { as: user });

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
  it("takes the playbook out of use for the owner and its members and keeps everything of it", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect(response.status).toBe(204);
    expect((await callApi(`/playbooks/${playbookId}`, { as: owner })).status).toBe(404);
    expect((await callApi(`/playbooks/${playbookId}`, { as: editor })).status).toBe(404);
    const list = await callApi("/playbooks", { as: editor });
    expect((await list.json<PlaybookListResponse>()).playbooks).toEqual([]);
    expect(await countRows("plays", playbookId)).toBe(1);
    expect(await countRows("memberships", playbookId)).toBe(2);
  });

  it("lists the playbook among the owner's deleted ones, and among nobody else's", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      title: "Week 1",
      editorIds: [editor.id],
    });

    await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    const asOwner = await callApi("/playbooks", { as: owner });
    expect((await asOwner.json<PlaybookListResponse>()).deletedPlaybooks).toEqual([
      { id: playbookId, title: "Week 1", deletedAt: expect.any(Number) },
    ]);
    const asEditor = await callApi("/playbooks", { as: editor });
    expect((await asEditor.json<PlaybookListResponse>()).deletedPlaybooks).toEqual([]);
  });

  it("stops the view link and the invite link while the playbook is deleted", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token } = await createViewLink(owner, playbookId);
    const inviteToken = await seedInviteLink({ playbookId });
    await seedSnapshot({ playbookId, items: [] });

    await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect((await callView(`/${token}/snapshot.json`)).status).toBe(404);
    expect((await callApi(`/join/${inviteToken}`, { as: newcomer })).status).toBe(404);
    const joined = await callApi(`/join/${inviteToken}`, { as: newcomer, method: "POST" });
    expect(joined.status).toBe(404);
    expect(await countRows("memberships", playbookId)).toBe(1);
  });

  it("answers 403 to an editor and keeps the playbook in use", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}`, { as: editor, method: "DELETE" });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect((await callApi(`/playbooks/${playbookId}`, { as: owner })).status).toBe(200);
  });
});

describe("POST /api/deleted-playbooks/:id/restore", () => {
  it("puts the playbook back in use, with its members and its links", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const { token } = await createViewLink(owner, playbookId);
    await seedSnapshot({ playbookId, items: [] });
    await setDeletedAt(playbookId, Date.now() - DAY_MS);

    const response = await callApi(`/deleted-playbooks/${playbookId}/restore`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(200);
    const { playbook } = await response.json<RestorePlaybookResponse>();
    expect(playbook).toMatchObject({ id: playbookId, deletedAt: null });
    expect((await callApi(`/playbooks/${playbookId}`, { as: editor })).status).toBe(200);
    expect((await callView(`/${token}/snapshot.json`)).status).toBe(200);
  });

  it("answers 404 to an editor of the playbook, which stays deleted", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await setDeletedAt(playbookId, Date.now());

    const response = await callApi(`/deleted-playbooks/${playbookId}/restore`, {
      as: editor,
      method: "POST",
    });

    expect(response.status).toBe(404);
    expect((await callApi(`/playbooks/${playbookId}`, { as: owner })).status).toBe(404);
  });

  it("answers 404 once the 30 days are over", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await setDeletedAt(playbookId, Date.now() - 31 * DAY_MS);

    const response = await callApi(`/deleted-playbooks/${playbookId}/restore`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(404);
    const list = await callApi("/playbooks", { as: owner });
    expect((await list.json<PlaybookListResponse>()).deletedPlaybooks).toEqual([]);
  });
});

describe("DELETE /api/deleted-playbooks/:id", () => {
  it("removes the deleted playbook for good, with its plays, memberships, links, and snapshot", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await seedPlay({ playbookId, position: 0 });
    await createViewLink(owner, playbookId);
    await seedInviteLink({ playbookId });
    await seedSnapshot({ playbookId, items: [] });
    await setDeletedAt(playbookId, Date.now());

    const response = await callApi(`/deleted-playbooks/${playbookId}`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    for (const table of [
      "playbooks",
      "plays",
      "memberships",
      "view_links",
      "invite_links",
      "snapshots",
    ]) {
      expect(await countRows(table, playbookId)).toBe(0);
    }
  });

  it("deletes the published images of the playbook and leaves those of other playbooks", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const imageKey = imageKeyOf(playbookId, crypto.randomUUID(), 1);
    const otherImageKey = imageKeyOf(otherPlaybookId, crypto.randomUUID(), 1);
    await env.SNAPSHOTS.put(imageKey, PNG_BYTES);
    await env.SNAPSHOTS.put(otherImageKey, PNG_BYTES);
    await setDeletedAt(playbookId, Date.now());

    const response = await callApi(`/deleted-playbooks/${playbookId}`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await env.SNAPSHOTS.head(imageKey)).toBeNull();
    expect(await env.SNAPSHOTS.head(otherImageKey)).not.toBeNull();
  });

  it("answers 404 for a playbook that is in use and removes nothing", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/deleted-playbooks/${playbookId}`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(404);
    expect(await countRows("playbooks", playbookId)).toBe(1);
  });
});

describe("the scheduled removal of deleted playbooks", () => {
  it("removes the playbooks deleted more than 30 days ago, with their images, and keeps the others", async () => {
    const owner = await signInUser("Owner");
    const now = Date.now();
    const expired = await seedPlaybook({ ownerId: owner.id });
    const restorable = await seedPlaybook({ ownerId: owner.id });
    const inUse = await seedPlaybook({ ownerId: owner.id });
    await setDeletedAt(expired, now - 31 * DAY_MS);
    await setDeletedAt(restorable, now - 29 * DAY_MS);
    const imageKey = imageKeyOf(expired, crypto.randomUUID(), 1);
    await env.SNAPSHOTS.put(imageKey, PNG_BYTES);

    await worker.scheduled(
      createScheduledController({ scheduledTime: now }),
      env,
      createExecutionContext(),
    );

    expect(await countRows("playbooks", expired)).toBe(0);
    expect(await env.SNAPSHOTS.head(imageKey)).toBeNull();
    expect(await countRows("playbooks", restorable)).toBe(1);
    expect(await countRows("playbooks", inUse)).toBe(1);
  });
});

describe("POST /api/playbooks/:id/duplicate", () => {
  it("gives the caller a playbook with the plays in order, the hidden one still hidden and the deleted one left out", async () => {
    const owner = await signInUser("Owner");
    const sourceId = await seedPlaybook({ ownerId: owner.id, title: "Week 1" });
    const meshId = await seedPlay({ playbookId: sourceId, position: 0, title: "Mesh" });
    await seedPlay({ playbookId: sourceId, position: 1, title: "Gone", deletedAt: Date.now() });
    await seedPlay({ playbookId: sourceId, position: 2, title: "Wrinkle", hidden: true });
    await env.DB.prepare("update plays set notes = ?, data = ?, version = 7 where id = ?")
      .bind("Z: corner", '{"players":[1]}', meshId)
      .run();

    const response = await callApi(`/playbooks/${sourceId}/duplicate`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(201);
    const { playbook } = await response.json<DuplicatePlaybookResponse>();
    expect(playbook).toMatchObject({ title: "Week 1 (copy)", ownerId: owner.id });
    const copy = await readPlaybook(playbook.id, owner);
    expect(copy.role).toBe("owner");
    expect(
      copy.plays.map(({ title, notes, data, hidden, version }) => ({
        title,
        notes,
        data,
        hidden,
        version,
      })),
    ).toEqual([
      { title: "Mesh", notes: "Z: corner", data: { players: [1] }, hidden: false, version: 1 },
      { title: "Wrinkle", notes: "", data: {}, hidden: true, version: 1 },
    ]);
    expect(copy.deletedPlays).toEqual([]);
  });

  it("copies the tags and the templates in their order, each play carrying the copies of its tags", async () => {
    const owner = await signInUser("Owner");
    const sourceId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId: sourceId, position: 0 });
    await seedPlay({ playbookId: sourceId, position: 1 });
    const firstTagId = await seedTag({
      playbookId: sourceId,
      name: "3rd down",
      color: "red",
      playIds: [playId],
      createdAt: LONG_AGO,
    });
    await seedTag({ playbookId: sourceId, name: "Trips", createdAt: LONG_AGO + 1 });
    await seedTemplate({ playbookId: sourceId, title: "Gun", data: '{"players":[1]}' });

    const response = await callApi(`/playbooks/${sourceId}/duplicate`, {
      as: owner,
      method: "POST",
    });

    const { playbook } = await response.json<DuplicatePlaybookResponse>();
    const copy = await readPlaybook(playbook.id, owner);
    expect(copy.tags.map(({ name, color }) => ({ name, color }))).toEqual([
      { name: "3rd down", color: "red" },
      { name: "Trips", color: "gray" },
    ]);
    const [firstTag] = copy.tags;
    const [firstPlay] = copy.plays;
    expect(firstTag?.id).not.toBe(firstTagId);
    expect(copy.playTagIds).toEqual({ [firstPlay?.id ?? ""]: [firstTag?.id] });
    expect(copy.templates.map(({ title, data }) => ({ title, data }))).toEqual([
      { title: "Gun", data: { players: [1] } },
    ]);
  });

  it("lets an editor take a copy that has no other member, no link, and nothing published", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const sourceId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId: sourceId, position: 0 });
    await seedInviteLink({ playbookId: sourceId });
    await createViewLink(owner, sourceId);
    await seedSnapshot({
      playbookId: sourceId,
      items: [
        {
          playId,
          title: "Play",
          notes: "",
          version: 1,
          imageKey: imageKeyOf(sourceId, playId, 1),
        },
      ],
    });

    const response = await callApi(`/playbooks/${sourceId}/duplicate`, {
      as: editor,
      method: "POST",
    });

    expect(response.status).toBe(201);
    const { playbook } = await response.json<DuplicatePlaybookResponse>();
    expect(playbook.ownerId).toBe(editor.id);
    expect(await countRows("memberships", playbook.id)).toBe(1);
    expect(await countRows("invite_links", playbook.id)).toBe(0);
    expect(await countRows("view_links", playbook.id)).toBe(0);
    expect(await countRows("snapshots", playbook.id)).toBe(0);
    expect((await callApi(`/playbooks/${playbook.id}`, { as: owner })).status).toBe(404);
  });

  it("cuts a title that is at the limit, so that the copy's fits it too", async () => {
    const owner = await signInUser("Owner");
    const sourceId = await seedPlaybook({
      ownerId: owner.id,
      title: "x".repeat(PLAYBOOK_TITLE_MAX_LENGTH),
    });

    const response = await callApi(`/playbooks/${sourceId}/duplicate`, {
      as: owner,
      method: "POST",
    });

    const { playbook } = await response.json<DuplicatePlaybookResponse>();
    expect(playbook.title).toHaveLength(PLAYBOOK_TITLE_MAX_LENGTH);
    expect(playbook.title.endsWith("x (copy)")).toBe(true);
  });

  it("answers 404 to a signed-in user who is not a member and copies nothing", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const sourceId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${sourceId}/duplicate`, {
      as: stranger,
      method: "POST",
    });

    expect(response.status).toBe(404);
    const owned = await env.DB.prepare("select count(*) as n from playbooks where owner_id = ?")
      .bind(stranger.id)
      .first<{ n: number }>();
    expect(owned?.n).toBe(0);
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

  it("creates the play hidden and carrying the tags the request names, as a copy of a play is", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const tagId = await seedTag({ playbookId, name: "Red zone" });

    const response = await callApi(`/playbooks/${playbookId}/plays`, {
      as: owner,
      method: "POST",
      body: { title: "Mesh (copy)", data: {}, hidden: true, tagIds: [tagId] },
    });

    expect(response.status).toBe(201);
    const { play } = await response.json<PlayResponse>();
    expect(play.hidden).toBe(true);
    const { playTagIds } = await readPlaybook(playbookId, owner);
    expect(playTagIds[play.id]).toEqual([tagId]);
  });

  it("answers 400 and stores nothing when a tag belongs to another playbook", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const otherPlaybookId = await seedPlaybook({ ownerId: owner.id });
    const foreignTagId = await seedTag({ playbookId: otherPlaybookId, name: "Red zone" });

    const response = await callApi(`/playbooks/${playbookId}/plays`, {
      as: owner,
      method: "POST",
      body: { title: "Mesh", data: {}, tagIds: [foreignTagId] },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unknown_tag" });
    expect(await countRows("plays", playbookId)).toBe(0);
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
