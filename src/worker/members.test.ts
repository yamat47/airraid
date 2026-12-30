import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  type ApiErrorResponse,
  INVITE_LINK_LIFETIME_MS,
  type InvitationResponse,
  type InviteLinkResponse,
  type JoinResponse,
  type MemberResponse,
  type MembersResponse,
} from "../shared/api";
import { callApi } from "./test-support/api";
import {
  readPlaybook,
  seedInviteLink,
  seedPlay,
  seedPlaybook,
  seedSnapshot,
  seedTag,
  seedTemplate,
} from "./test-support/playbooks";
import { signInUser } from "./test-support/users";

// The owner first, then the editors as they joined (the seeds write every row at the same instant).
async function readMemberships(playbookId: string) {
  const rows = await env.DB.prepare(
    "select user_id, role from memberships where playbook_id = ? order by role desc, created_at",
  )
    .bind(playbookId)
    .all<{ user_id: string; role: string }>();
  return rows.results.map((row) => [row.user_id, row.role]);
}

async function setJoinedAt(playbookId: string, userId: string, joinedAt: number): Promise<void> {
  await env.DB.prepare(
    "update memberships set created_at = ? where playbook_id = ? and user_id = ?",
  )
    .bind(joinedAt, playbookId, userId)
    .run();
}

async function readInviteLinks(playbookId: string) {
  const rows = await env.DB.prepare(
    "select token, revoked_at from invite_links where playbook_id = ?",
  )
    .bind(playbookId)
    .all<{ token: string; revoked_at: number | null }>();
  return rows.results;
}

describe("GET /api/playbooks/:id/members", () => {
  it("lists the owner first and then the editors in the order they joined, to an editor too", async () => {
    const owner = await signInUser("Owner");
    const joinedSecond = await signInUser("Joined second");
    const joinedFirst = await signInUser("Joined first");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      editorIds: [joinedSecond.id, joinedFirst.id],
    });
    // The seed writes every membership at the same instant; the owner's is made the latest, so
    // that neither rule (the owner first, the editors by their time) can stand in for the other.
    await setJoinedAt(playbookId, joinedFirst.id, 1_000);
    await setJoinedAt(playbookId, joinedSecond.id, 2_000);
    await setJoinedAt(playbookId, owner.id, 3_000);

    const response = await callApi(`/playbooks/${playbookId}/members`, { as: joinedSecond });

    expect(response.status).toBe(200);
    const { members } = await response.json<MembersResponse>();
    expect(members.map(({ userId, name, role }) => ({ userId, name, role }))).toEqual([
      { userId: owner.id, name: "Owner", role: "owner" },
      { userId: joinedFirst.id, name: "Joined first", role: "editor" },
      { userId: joinedSecond.id, name: "Joined second", role: "editor" },
    ]);
  });

  it("names each member by the user ID they chose and keeps the email to themselves", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/members`, { as: owner });

    const { members } = await response.json<MembersResponse>();
    expect(members).toEqual([
      {
        userId: owner.id,
        name: "Owner",
        handle: owner.handle,
        role: "owner",
        joinedAt: expect.any(Number),
      },
    ]);
  });

  it("lists a member from before user IDs, who has chosen none yet, by the name alone", async () => {
    const owner = await signInUser("Owner");
    const earlyEditor = await signInUser("Early editor", { hasProfile: false });
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [earlyEditor.id] });

    const response = await callApi(`/playbooks/${playbookId}/members`, { as: owner });

    const { members } = await response.json<MembersResponse>();
    expect(members[1]).toMatchObject({ name: "Early editor", handle: null });
  });

  it("answers 404 to a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/members`, { as: stranger });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("PUT /api/playbooks/:id/owner", () => {
  it("makes the editor the owner and the owner an editor, the other members staying as they were", async () => {
    const owner = await signInUser("Owner");
    const heir = await signInUser("Heir");
    const editor = await signInUser("Editor");
    const viewer = await signInUser("Viewer");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      editorIds: [heir.id, editor.id],
      viewerIds: [viewer.id],
    });

    const response = await callApi(`/playbooks/${playbookId}/owner`, {
      as: owner,
      method: "PUT",
      body: { userId: heir.id },
    });

    expect(response.status).toBe(204);
    const memberships = await readMemberships(playbookId);
    expect(memberships).toHaveLength(4);
    expect(memberships).toEqual(
      expect.arrayContaining([
        [owner.id, "editor"],
        [heir.id, "owner"],
        [editor.id, "editor"],
        [viewer.id, "viewer"],
      ]),
    );
    const row = await env.DB.prepare("select owner_id from playbooks where id = ?")
      .bind(playbookId)
      .first();
    expect(row).toEqual({ owner_id: heir.id });
  });

  it("answers 404 for a user who is not in the playbook and keeps the owner", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/owner`, {
      as: owner,
      method: "PUT",
      body: { userId: stranger.id },
    });

    expect(response.status).toBe(404);
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers 403 to an editor who would take the playbook over", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/owner`, {
      as: editor,
      method: "PUT",
      body: { userId: editor.id },
    });

    expect(response.status).toBe(403);
    expect(await readMemberships(playbookId)).toEqual([
      [owner.id, "owner"],
      [editor.id, "editor"],
    ]);
  });
});

describe("PUT /api/playbooks/:id/members/:userId", () => {
  it("makes an editor a viewer, who reads the playbook and can no longer change a play", async () => {
    const owner = await signInUser("Owner");
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [coach.id] });
    const playId = await seedPlay({ playbookId, position: 0 });

    const response = await callApi(`/playbooks/${playbookId}/members/${coach.id}`, {
      as: owner,
      method: "PUT",
      body: { role: "viewer" },
    });

    expect(response.status).toBe(200);
    expect(await response.json<MemberResponse>()).toEqual({
      member: { userId: coach.id, role: "viewer" },
    });
    const read = await callApi(`/playbooks/${playbookId}`, { as: coach });
    expect(read.status).toBe(200);
    const save = await callApi(`/plays/${playId}`, {
      as: coach,
      method: "PATCH",
      body: { version: 1, title: "Changed" },
    });
    expect(save.status).toBe(403);
  });

  it("makes a viewer an editor", async () => {
    const owner = await signInUser("Owner");
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: owner.id, viewerIds: [coach.id] });

    const response = await callApi(`/playbooks/${playbookId}/members/${coach.id}`, {
      as: owner,
      method: "PUT",
      body: { role: "editor" },
    });

    expect(response.status).toBe(200);
    expect(await readMemberships(playbookId)).toEqual([
      [owner.id, "owner"],
      [coach.id, "editor"],
    ]);
  });

  it("answers 400 for the owner's own row, which stays the owner's", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/members/${owner.id}`, {
      as: owner,
      method: "PUT",
      body: { role: "viewer" },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "owner_role_fixed" });
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers 400 when the role is owner, which only a transfer gives", async () => {
    const owner = await signInUser("Owner");
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [coach.id] });

    const response = await callApi(`/playbooks/${playbookId}/members/${coach.id}`, {
      as: owner,
      method: "PUT",
      body: { role: "owner" },
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
  });

  it("answers 404 for a user who is not in the playbook", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/members/${stranger.id}`, {
      as: owner,
      method: "PUT",
      body: { role: "viewer" },
    });

    expect(response.status).toBe(404);
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers 403 to an editor, who cannot make another coach a viewer", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const other = await signInUser("Other");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id, other.id] });

    const response = await callApi(`/playbooks/${playbookId}/members/${other.id}`, {
      as: editor,
      method: "PUT",
      body: { role: "viewer" },
    });

    expect(response.status).toBe(403);
    expect(await readMemberships(playbookId)).toEqual(
      expect.arrayContaining([[other.id, "editor"]]),
    );
  });
});

describe("a viewer", () => {
  it.each([
    ["publish", "GET", "/publish-plan"],
    ["duplicate the playbook", "POST", "/duplicate"],
    ["add a play", "POST", "/plays"],
    ["add a tag", "POST", "/tags"],
    ["add a template", "POST", "/templates"],
    ["read the invite link", "GET", "/invite-link"],
  ] as const)("cannot %s", async (_what, method, path) => {
    const owner = await signInUser("Owner");
    const viewer = await signInUser("Viewer");
    const playbookId = await seedPlaybook({ ownerId: owner.id, viewerIds: [viewer.id] });

    const response = await callApi(`/playbooks/${playbookId}${path}`, { as: viewer, method });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
  });

  it("reads the playbook's title, the coaches, and the published version, and no play as it is saved", async () => {
    const owner = await signInUser("Owner");
    const viewer = await signInUser("Viewer");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      title: "Red zone",
      viewerIds: [viewer.id],
    });
    const playId = await seedPlay({ playbookId, position: 0, title: "Saved" });
    await seedPlay({ playbookId, position: 1, title: "Deleted", deletedAt: Date.now() });
    await seedTag({ playbookId, name: "Trips", playIds: [playId] });
    await seedTemplate({ playbookId });
    await seedSnapshot({ playbookId, items: [] });

    const playbook = await readPlaybook(playbookId, viewer);
    const members = await callApi(`/playbooks/${playbookId}/members`, { as: viewer });
    const snapshot = await callApi(`/playbooks/${playbookId}/snapshot`, { as: viewer });

    expect(playbook).toMatchObject({
      playbook: { title: "Red zone" },
      role: "viewer",
      plays: [],
      deletedPlays: [],
      tags: [],
      playTagIds: {},
      templates: [],
    });
    expect(members.status).toBe(200);
    expect(snapshot.status).toBe(200);
  });
});

describe("DELETE /api/playbooks/:id/members/:userId", () => {
  it("lets the owner remove an editor", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/members/${editor.id}`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("switches the invite link off, so the removed editor cannot join again with it", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId });

    await callApi(`/playbooks/${playbookId}/members/${editor.id}`, { as: owner, method: "DELETE" });
    const response = await callApi(`/join/${token}`, { as: editor, method: "POST" });

    expect(response.status).toBe(404);
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers 403 to an editor and keeps the member", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const other = await signInUser("Other");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      editorIds: [editor.id, other.id],
    });

    const response = await callApi(`/playbooks/${playbookId}/members/${other.id}`, {
      as: editor,
      method: "DELETE",
    });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect(await readMemberships(playbookId)).toHaveLength(3);
  });

  it("answers 400 and keeps the owner when the owner's own row is targeted", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/members/${owner.id}`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "owner_not_removable" });
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });
});

describe("DELETE /api/playbooks/:id/membership", () => {
  it("lets an editor leave, the other members staying", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const other = await signInUser("Other");
    const playbookId = await seedPlaybook({
      ownerId: owner.id,
      editorIds: [editor.id, other.id],
    });

    const response = await callApi(`/playbooks/${playbookId}/membership`, {
      as: editor,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await readMemberships(playbookId)).toEqual([
      [owner.id, "owner"],
      [other.id, "editor"],
    ]);
  });

  it("lets a viewer leave", async () => {
    const owner = await signInUser("Owner");
    const viewer = await signInUser("Viewer");
    const playbookId = await seedPlaybook({ ownerId: owner.id, viewerIds: [viewer.id] });

    const response = await callApi(`/playbooks/${playbookId}/membership`, {
      as: viewer,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("keeps the invite link on, so the editor who left can join again with it", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId });

    await callApi(`/playbooks/${playbookId}/membership`, { as: editor, method: "DELETE" });
    const response = await callApi(`/join/${token}`, { as: editor, method: "POST" });

    expect(response.status).toBe(201);
  });

  it("answers 403 to the owner and keeps them in the playbook", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/membership`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect(await readMemberships(playbookId)).toHaveLength(2);
  });
});

describe("POST /api/playbooks/:id/invite-link", () => {
  it("creates a link for the owner", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(201);
    const { inviteLink } = await response.json<InviteLinkResponse>();
    expect(inviteLink?.token).toEqual(expect.any(String));
    expect(await readInviteLinks(playbookId)).toEqual([
      { token: inviteLink?.token, revoked_at: null },
    ]);
  });

  it("makes the link one for editors that works for seven days", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const before = Date.now();

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "POST",
    });

    const { inviteLink } = await response.json<InviteLinkResponse>();
    expect(inviteLink?.role).toBe("editor");
    expect(inviteLink?.expiresAt).toBeGreaterThanOrEqual(before + INVITE_LINK_LIFETIME_MS);
    expect(inviteLink?.expiresAt).toBeLessThanOrEqual(Date.now() + INVITE_LINK_LIFETIME_MS);
  });

  it("makes a new link in the place of one that is past its time", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const expired = await seedInviteLink({ playbookId, expiresAt: Date.now() - 1 });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(201);
    const { inviteLink } = await response.json<InviteLinkResponse>();
    expect(inviteLink?.token).not.toBe(expired);
    expect(await readInviteLinks(playbookId)).toEqual(
      expect.arrayContaining([
        { token: expired, revoked_at: expect.any(Number) },
        { token: inviteLink?.token, revoked_at: null },
      ]),
    );
  });

  it("answers the active link and creates no second one when a link exists", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "POST",
    });

    expect(response.status).toBe(200);
    expect(await response.json<InviteLinkResponse>()).toEqual({
      inviteLink: { token, role: "editor", expiresAt: expect.any(Number) },
    });
    expect(await readInviteLinks(playbookId)).toEqual([{ token, revoked_at: null }]);
  });

  it("answers one link to calls that arrive at the same time, and leaves one active row", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const responses = await Promise.all(
      [1, 2, 3].map(() =>
        callApi(`/playbooks/${playbookId}/invite-link`, { as: owner, method: "POST" }),
      ),
    );

    const tokens = await Promise.all(
      responses.map(
        async (response) => (await response.json<InviteLinkResponse>()).inviteLink?.token,
      ),
    );
    const active = (await readInviteLinks(playbookId)).filter((row) => row.revoked_at === null);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 201]);
    expect(active.map((row) => row.token)).toEqual([tokens[0]]);
    expect(new Set(tokens).size).toBe(1);
  });

  it("answers 403 to an editor and creates nothing", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: editor,
      method: "POST",
    });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
    expect(await readInviteLinks(playbookId)).toEqual([]);
  });
});

describe("GET /api/playbooks/:id/invite-link", () => {
  it("answers the active link to the owner", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, { as: owner });

    expect(response.status).toBe(200);
    expect(await response.json<InviteLinkResponse>()).toEqual({
      inviteLink: { token, role: "editor", expiresAt: expect.any(Number) },
    });
  });

  it("answers null for a link that is past its time", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedInviteLink({ playbookId, expiresAt: Date.now() - 1 });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, { as: owner });

    expect(await response.json<InviteLinkResponse>()).toEqual({ inviteLink: null });
  });

  it("answers null to the owner while no link is active", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedInviteLink({ playbookId, revoked: true });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, { as: owner });

    expect(response.status).toBe(200);
    expect(await response.json<InviteLinkResponse>()).toEqual({ inviteLink: null });
  });

  it("answers 403 to an editor, who would otherwise read the token that admits anyone", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, { as: editor });

    expect(response.status).toBe(403);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "forbidden" });
  });

  it("answers 404 to a signed-in user who is not a member", async () => {
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, { as: stranger });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });
});

describe("DELETE /api/playbooks/:id/invite-link", () => {
  it("lets the owner revoke the active link, after which it no longer admits anyone", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "DELETE",
    });

    expect(response.status).toBe(204);
    expect(await readInviteLinks(playbookId)).toEqual([{ token, revoked_at: expect.any(Number) }]);
    const join = await callApi(`/join/${token}`, { as: newcomer, method: "POST" });
    expect(join.status).toBe(404);
  });

  it("answers 403 to an editor and keeps the link active", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: editor,
      method: "DELETE",
    });

    expect(response.status).toBe(403);
    expect(await readInviteLinks(playbookId)).toEqual([{ token, revoked_at: null }]);
  });
});

describe("PUT /api/playbooks/:id/invite-link", () => {
  it("makes the link one for viewers, and whoever joins through it then is a viewer", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "PUT",
      body: { role: "viewer" },
    });
    const joined = await callApi(`/join/${token}`, { as: newcomer, method: "POST" });

    expect(response.status).toBe(200);
    const { inviteLink } = await response.json<InviteLinkResponse>();
    expect(inviteLink).toMatchObject({ token, role: "viewer" });
    expect(await joined.json<JoinResponse>()).toEqual({ playbookId, role: "viewer" });
    expect(await readMemberships(playbookId)).toEqual(
      expect.arrayContaining([[newcomer.id, "viewer"]]),
    );
  });

  it("answers 404 while the playbook has no link that is on", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedInviteLink({ playbookId, revoked: true });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: owner,
      method: "PUT",
      body: { role: "viewer" },
    });

    expect(response.status).toBe(404);
  });

  it("answers 403 to an editor and leaves the link one for editors", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await seedInviteLink({ playbookId });

    const response = await callApi(`/playbooks/${playbookId}/invite-link`, {
      as: editor,
      method: "PUT",
      body: { role: "viewer" },
    });

    expect(response.status).toBe(403);
    const read = await callApi(`/playbooks/${playbookId}/invite-link`, { as: owner });
    expect((await read.json<InviteLinkResponse>()).inviteLink?.role).toBe("editor");
  });
});

describe("GET /api/join/:token", () => {
  it("answers the playbook, its owner, and the role the link gives, to a user who is not in it", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id, title: "Red zone" });
    const token = await seedInviteLink({ playbookId, role: "viewer" });

    const response = await callApi(`/join/${token}`, { as: newcomer });

    expect(response.status).toBe(200);
    expect(await response.json<InvitationResponse>()).toEqual({
      playbook: { id: playbookId, title: "Red zone" },
      owner: { name: "Owner", handle: owner.handle },
      role: "viewer",
      membership: null,
    });
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers the role a member already has", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId, role: "viewer" });

    const response = await callApi(`/join/${token}`, { as: editor });

    expect((await response.json<InvitationResponse>()).membership).toBe("editor");
  });

  it.each([
    ["revoked", { revoked: true }],
    ["past its time", { expiresAt: Date.now() - 1 }],
  ])("answers 404 for a link that is %s", async (_state, link) => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId, ...link });

    const response = await callApi(`/join/${token}`, { as: newcomer });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
  });

  it("answers 401 without a session", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/join/${token}`);

    expect(response.status).toBe(401);
  });
});

describe("POST /api/join/:token", () => {
  it("makes the signed-in caller an editor of the playbook behind the link", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/join/${token}`, { as: newcomer, method: "POST" });

    expect(response.status).toBe(201);
    expect(await response.json<JoinResponse>()).toEqual({ playbookId, role: "editor" });
    expect(await readMemberships(playbookId)).toEqual([
      [owner.id, "owner"],
      [newcomer.id, "editor"],
    ]);
  });

  it("answers the existing membership and adds nothing when the caller is already a member", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId });

    const asEditor = await callApi(`/join/${token}`, { as: editor, method: "POST" });
    const asOwner = await callApi(`/join/${token}`, { as: owner, method: "POST" });

    expect(asEditor.status).toBe(200);
    expect(await asEditor.json<JoinResponse>()).toEqual({ playbookId, role: "editor" });
    expect(asOwner.status).toBe(200);
    expect(await asOwner.json<JoinResponse>()).toEqual({ playbookId, role: "owner" });
    expect(await readMemberships(playbookId)).toEqual([
      [owner.id, "owner"],
      [editor.id, "editor"],
    ]);
  });

  it("adds one membership when the same user's requests arrive at the same time", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const responses = await Promise.all(
      [1, 2, 3].map(() => callApi(`/join/${token}`, { as: newcomer, method: "POST" })),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 201]);
    expect(await readMemberships(playbookId)).toEqual([
      [owner.id, "owner"],
      [newcomer.id, "editor"],
    ]);
  });

  it("keeps an editor an editor when the link is one for viewers", async () => {
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId, role: "viewer" });

    const response = await callApi(`/join/${token}`, { as: editor, method: "POST" });

    expect(await response.json<JoinResponse>()).toEqual({ playbookId, role: "editor" });
  });

  it("answers 404 for a link that is past its time and adds nobody", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId, expiresAt: Date.now() - 1 });

    const response = await callApi(`/join/${token}`, { as: newcomer, method: "POST" });

    expect(response.status).toBe(404);
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers 404 for a revoked token and adds nobody", async () => {
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId, revoked: true });

    const response = await callApi(`/join/${token}`, { as: newcomer, method: "POST" });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "not_found" });
    expect(await readMemberships(playbookId)).toEqual([[owner.id, "owner"]]);
  });

  it("answers 401 without a session", async () => {
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await callApi(`/join/${token}`, { method: "POST" });

    expect(response.status).toBe(401);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unauthorized" });
  });
});
