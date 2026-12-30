import { createExecutionContext, createScheduledController, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  PlaybookEventsResponse,
  PlaybookResponse,
  PlayResponse,
} from "../shared/api";
import { EVENTS_PAGE_SIZE } from "../shared/events";
import worker from "./index";
import { callApi } from "./test-support/api";
import {
  readPlaybook,
  seedInviteLink,
  seedPlay,
  seedPlaybook,
  seedTemplate,
} from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";

const DAY_MS = 24 * 60 * 60 * 1000;

async function readEvents(playbookId: string, as: TestUser, query = "") {
  const response = await callApi(`/playbooks/${playbookId}/events${query}`, { as });
  return response.json<PlaybookEventsResponse>();
}

async function seedEvent(playbookId: string, actorId: string, createdAt: number): Promise<string> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "insert into playbook_events (id, playbook_id, actor_id, action, subject, created_at) values (?, ?, ?, 'play.created', '{}', ?)",
  )
    .bind(id, playbookId, actorId, createdAt)
    .run();
  return id;
}

describe("GET /api/playbooks/:id/events", () => {
  it("answers what was done to the plays, the newest first, with who did it", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0, title: "Mesh" });
    const hide = { as: editor, method: "PUT", body: { hidden: true } } as const;

    await callApi(`/plays/${playId}/hidden`, hide);
    await callApi(`/plays/${playId}`, { as: owner, method: "DELETE" });
    await callApi(`/deleted-plays/${playId}/restore`, { as: owner, method: "POST" });

    const { events, earlier } = await readEvents(playbookId, owner);
    expect(events).toEqual([
      expect.objectContaining({
        action: "play.restored",
        title: "Mesh",
        actor: { name: "Owner", handle: owner.handle },
      }),
      expect.objectContaining({ action: "play.deleted", title: "Mesh" }),
      expect.objectContaining({
        action: "play.hidden",
        title: "Mesh",
        actor: { name: "Editor", handle: editor.handle },
        at: expect.any(Number),
      }),
    ]);
    expect(earlier).toBeNull();
  });

  it("answers who joined, whose role was changed, who was removed, and who got the playbook", async () => {
    const owner = await signInUser("Owner");
    const coach = await signInUser("Coach");
    const heir = await signInUser("Heir");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [heir.id] });
    const token = await seedInviteLink({ playbookId, role: "viewer" });
    const member = `/playbooks/${playbookId}/members/${coach.id}`;

    await callApi(`/join/${token}`, { as: coach, method: "POST" });
    await callApi(member, { as: owner, method: "PUT", body: { role: "editor" } });
    await callApi(member, { as: owner, method: "DELETE" });
    await callApi(`/playbooks/${playbookId}/owner`, {
      as: owner,
      method: "PUT",
      body: { userId: heir.id },
    });

    const { events } = await readEvents(playbookId, heir);
    const coachSeen = { name: "Coach", handle: coach.handle };
    expect(events).toEqual([
      expect.objectContaining({
        action: "playbook.transferred",
        member: { name: "Heir", handle: heir.handle },
      }),
      expect.objectContaining({ action: "member.removed", member: coachSeen }),
      expect.objectContaining({ action: "member.role_changed", member: coachSeen, role: "editor" }),
      expect.objectContaining({ action: "member.joined", actor: coachSeen, role: "viewer" }),
    ]);
  });

  it.each([
    ["the playbook renamed", "PATCH", "", { title: "Week 2" }, "playbook.renamed"],
    ["a play added", "POST", "/plays", { title: "Mesh", notes: "", data: {} }, "play.created"],
    ["a template added", "POST", "/templates", { title: "Trips", data: {} }, "template.created"],
    ["the invite link switched on", "POST", "/invite-link", undefined, "invite_link.created"],
    ["the players' link switched on", "POST", "/view-link", {}, "view_link.created"],
    ["a copy taken", "POST", "/duplicate", undefined, "playbook.duplicated"],
  ] as const)("records %s", async (_what, method, path, body, action) => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}${path}`, {
      as: owner,
      method,
      body,
    });

    expect(response.ok).toBe(true);
    const { events } = await readEvents(playbookId, owner);
    expect(events.map((event) => event.action)).toEqual([action]);
  });

  it("records a link switched off, and nothing when no link was on", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedInviteLink({ playbookId });
    const link = `/playbooks/${playbookId}/invite-link`;

    await callApi(link, { as: owner, method: "DELETE" });
    await callApi(link, { as: owner, method: "DELETE" });

    const { events } = await readEvents(playbookId, owner);
    expect(events.map((event) => event.action)).toEqual(["invite_link.revoked"]);
  });

  it("records a template deleted and no save of a play or a template", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const playId = await seedPlay({ playbookId, position: 0 });
    const templateId = await seedTemplate({ playbookId, title: "Trips" });
    const save = { as: owner, method: "PATCH", body: { version: 1, title: "Saved" } } as const;

    await callApi(`/plays/${playId}`, save);
    await callApi(`/templates/${templateId}`, save);
    await callApi(`/templates/${templateId}`, { as: owner, method: "DELETE" });

    const { events } = await readEvents(playbookId, owner);
    expect(events).toEqual([
      expect.objectContaining({ action: "template.deleted", title: "Saved" }),
    ]);
  });

  it("answers no name for a coach who deleted their account since", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await callApi(`/playbooks/${playbookId}/membership`, { as: editor, method: "DELETE" });

    await callApi("/me", { as: editor, method: "DELETE", body: { playbooks: [] } });

    const { events } = await readEvents(playbookId, owner);
    expect(events).toEqual([expect.objectContaining({ action: "member.left", actor: null })]);
  });

  it("answers a page of the newest events and the earlier ones after it", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const now = Date.now();
    const oldest = await seedEvent(playbookId, owner.id, now - 1000);
    for (let index = 0; index < EVENTS_PAGE_SIZE; index += 1) {
      await seedEvent(playbookId, owner.id, now - index);
    }

    const first = await readEvents(playbookId, owner);
    const second = await readEvents(playbookId, owner, `?before=${first.earlier}`);

    expect(first.events).toHaveLength(EVENTS_PAGE_SIZE);
    expect(first.earlier).toBe(now - EVENTS_PAGE_SIZE + 1);
    expect(second.events.map((event) => event.id)).toEqual([oldest]);
    expect(second.earlier).toBeNull();
  });

  it("answers 403 to an editor", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/events`, { as: editor });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
  });

  it("answers 400 when `before` is not a time", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/events?before=yesterday`, {
      as: owner,
    });

    expect(response.status).toBe(400);
  });
});

describe("the scheduled removal of events", () => {
  it("removes the events that are more than a year old and keeps the others", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const now = Date.now();
    await seedEvent(playbookId, owner.id, now - 366 * DAY_MS);
    const kept = await seedEvent(playbookId, owner.id, now - 364 * DAY_MS);

    await worker.scheduled(
      createScheduledController({ scheduledTime: now }),
      env,
      createExecutionContext(),
    );

    const rows = await env.DB.prepare("select id from playbook_events where playbook_id = ?")
      .bind(playbookId)
      .all<{ id: string }>();
    expect(rows.results).toEqual([{ id: kept }]);
  });
});

describe("who saved a play last", () => {
  it("is the coach who added it, then the coach whose save applied", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const created = await callApi(`/playbooks/${playbookId}/plays`, {
      as: owner,
      method: "POST",
      body: { title: "Mesh", notes: "", data: {} },
    });
    const { play } = await created.json<PlayResponse>();

    const saved = await callApi(`/plays/${play.id}`, {
      as: editor,
      method: "PATCH",
      body: { version: 1, notes: "Z: corner" },
    });

    expect(play.updatedBy).toBe(owner.id);
    expect((await saved.json<PlayResponse>()).play.updatedBy).toBe(editor.id);
    const playbook: PlaybookResponse = await readPlaybook(playbookId, owner);
    expect(playbook.people).toEqual({ [editor.id]: { name: "Editor", handle: editor.handle } });
  });

  it("is nobody once that coach deleted their account, and the play stays", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await callApi(`/playbooks/${playbookId}/plays`, {
      as: editor,
      method: "POST",
      body: { title: "Mesh", notes: "", data: {} },
    });

    const deleted = await callApi("/me", {
      as: editor,
      method: "DELETE",
      body: { playbooks: [] },
    });

    expect(deleted.status).toBe(204);
    const playbook = await readPlaybook(playbookId, owner);
    expect(playbook.plays.map((play) => play.updatedBy)).toEqual([null]);
    expect(playbook.people).toEqual({});
  });
});
