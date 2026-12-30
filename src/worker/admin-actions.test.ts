import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  AdminAccountResponse,
  AdminAction,
  AdminActionsResponse,
  AdminPlaybookResponse,
} from "../shared/admin";
import type { ApiErrorResponse, MembersResponse } from "../shared/api";
import { callApi, callView } from "./test-support/api";
import { drawCode, signInOperator, signInUnlockedOperator } from "./test-support/operator";
import { imageKeyOf, seedInviteLink, seedPlaybook, seedSnapshot } from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";
import { createViewLink } from "./test-support/view-links";

const REASON = "Asked for by the coach in an email of today";

function act(operator: TestUser, path: string, body: object = {}): Promise<Response> {
  return callApi(`/admin${path}`, {
    as: operator,
    method: "POST",
    body: { reason: REASON, ...body },
  });
}

async function actionsOfPlaybook(operator: TestUser, playbookId: string): Promise<AdminAction[]> {
  const response = await callApi(`/admin/playbooks/${playbookId}`, { as: operator });
  return [...(await response.json<AdminPlaybookResponse>()).actions];
}

async function actionsOfAccount(operator: TestUser, accountId: string): Promise<AdminAction[]> {
  const response = await callApi(`/admin/accounts/${accountId}`, { as: operator });
  return [...(await response.json<AdminAccountResponse>()).actions];
}

// What stays findable of something that is gone: the record itself, by the id it names.
async function recordedFor(column: "account_id" | "playbook_id", id: string) {
  const { results } = await env.DB.prepare(
    `select action, account_id as accountId, playbook_id as playbookId, playbook_code as playbookCode, reason from operator_actions where ${column} = ? order by created_at, action`,
  )
    .bind(id)
    .all();
  return results;
}

async function rolesOf(playbookId: string, as: TestUser) {
  const response = await callApi(`/playbooks/${playbookId}/members`, { as });
  const { members } = await response.json<MembersResponse>();
  return members.map(({ userId, role }) => ({ userId, role }));
}

describe("the operator's actions for someone who may not take them", () => {
  it("answers 404 to a coach and changes nothing", async () => {
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: coach.id });

    const response = await act(coach, `/playbooks/${playbookId}/delete`);

    expect(response.status).toBe(404);
    expect((await callApi(`/playbooks/${playbookId}`, { as: coach })).status).toBe(200);
  });

  it("answers 401 to an operator who has not typed the passphrase", async () => {
    const operator = await signInOperator();
    const coach = await signInUser("Coach");

    const response = await act(operator, `/accounts/${coach.id}/sign-out`);

    expect(response.status).toBe(401);
    expect((await callApi("/me", { as: coach })).status).toBe(200);
  });

  it("answers 400 without a reason and changes nothing", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");

    const response = await act(operator, `/accounts/${coach.id}/sign-out`, { reason: "  " });

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "invalid_body" });
    expect((await callApi("/me", { as: coach })).status).toBe(200);
  });
});

describe("POST /api/admin/accounts/:id/sign-out", () => {
  it("ends every session of the account and records it with the reason", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");

    const response = await act(operator, `/accounts/${coach.id}/sign-out`);

    expect(response.status).toBe(204);
    expect((await callApi("/me", { as: coach })).status).toBe(401);
    expect(await actionsOfAccount(operator, coach.id)).toEqual([
      {
        id: expect.any(String),
        at: expect.any(Number),
        action: "sign-out-account",
        operator: { id: operator.id, name: "Operator" },
        account: { id: coach.id, name: "Coach", handle: coach.handle },
        playbook: null,
        reason: REASON,
      },
    ]);
  });

  it("answers 404 for an id no account has", async () => {
    const operator = await signInUnlockedOperator();

    const response = await act(operator, `/accounts/${crypto.randomUUID()}/sign-out`);

    expect(response.status).toBe(404);
  });
});

describe("POST /api/admin/accounts/:id/delete", () => {
  it("deletes the account with the playbooks it owns and leaves the ones it was an editor of", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    const other = await signInUser("Other");
    const code = drawCode();
    const ownedId = await seedPlaybook({ ownerId: coach.id, code });
    const joinedId = await seedPlaybook({ ownerId: other.id, editorIds: [coach.id] });
    const imageKey = imageKeyOf(ownedId, crypto.randomUUID(), 1);
    await seedSnapshot({
      playbookId: ownedId,
      items: [{ playId: crypto.randomUUID(), title: "Mesh", notes: "", version: 1, imageKey }],
    });

    const response = await act(operator, `/accounts/${coach.id}/delete`, {
      playbookIds: [ownedId],
    });

    expect(response.status).toBe(204);
    expect((await callApi("/me", { as: coach })).status).toBe(401);
    expect((await callApi(`/admin/accounts/${coach.id}`, { as: operator })).status).toBe(404);
    expect((await callApi(`/admin/playbooks/${ownedId}`, { as: operator })).status).toBe(404);
    expect(await env.SNAPSHOTS.get(imageKey)).toBeNull();
    expect(await rolesOf(joinedId, other)).toEqual([{ userId: other.id, role: "owner" }]);
  });

  it("records the account by its id alone, and each playbook that went with it by its code", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    const code = drawCode();
    const ownedId = await seedPlaybook({ ownerId: coach.id, code });

    await act(operator, `/accounts/${coach.id}/delete`, { playbookIds: [ownedId] });

    expect(await recordedFor("account_id", coach.id)).toEqual([
      {
        action: "delete-playbook",
        accountId: coach.id,
        playbookId: ownedId,
        playbookCode: code,
        reason: REASON,
      },
      {
        action: "delete-account",
        accountId: coach.id,
        playbookId: null,
        playbookCode: null,
        reason: REASON,
      },
    ]);
  });

  it("answers 409 and deletes nothing when the account owns a playbook the operator was not shown", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    const shownId = await seedPlaybook({ ownerId: coach.id });
    const unseenId = await seedPlaybook({ ownerId: coach.id });

    const response = await act(operator, `/accounts/${coach.id}/delete`, {
      playbookIds: [shownId],
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "playbooks_changed" });
    expect((await callApi(`/playbooks/${shownId}`, { as: coach })).status).toBe(200);
    expect((await callApi(`/playbooks/${unseenId}`, { as: coach })).status).toBe(200);
    expect(await recordedFor("account_id", coach.id)).toEqual([]);
  });
});

describe("POST /api/admin/playbooks/:id/owner", () => {
  it("makes an editor the owner and the owner an editor", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const code = drawCode();
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id], code });

    const response = await act(operator, `/playbooks/${playbookId}/owner`, { userId: editor.id });

    expect(response.status).toBe(204);
    expect(await rolesOf(playbookId, editor)).toEqual([
      { userId: editor.id, role: "owner" },
      { userId: owner.id, role: "editor" },
    ]);
    expect(await actionsOfPlaybook(operator, playbookId)).toMatchObject([
      {
        action: "transfer-playbook",
        account: { id: editor.id, name: "Editor" },
        playbook: { id: playbookId, code },
        reason: REASON,
      },
    ]);
  });

  it("answers 404 for an account that is not in the playbook and leaves the owner", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const stranger = await signInUser("Stranger");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/owner`, {
      userId: stranger.id,
    });

    expect(response.status).toBe(404);
    expect(await rolesOf(playbookId, owner)).toEqual([{ userId: owner.id, role: "owner" }]);
    expect(await actionsOfPlaybook(operator, playbookId)).toEqual([]);
  });
});

describe("POST /api/admin/playbooks/:id/members", () => {
  it("makes the account with the user ID an editor, with or without the @", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/members`, {
      handle: `@${coach.handle}`,
    });

    expect(response.status).toBe(204);
    expect((await callApi(`/playbooks/${playbookId}`, { as: coach })).status).toBe(200);
    expect(await actionsOfPlaybook(operator, playbookId)).toMatchObject([
      { action: "add-member", account: { id: coach.id }, reason: REASON },
    ]);
  });

  it("answers 404 unknown_handle for a user ID no account has", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/members`, {
      handle: "nobody-at-all-00",
    });

    expect(response.status).toBe(404);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "unknown_handle" });
  });

  it("answers 409 already_member for a coach of the playbook and records nothing", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/members`, {
      handle: owner.handle,
    });

    expect(response.status).toBe(409);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "already_member" });
    expect(await rolesOf(playbookId, owner)).toEqual([{ userId: owner.id, role: "owner" }]);
    expect(await actionsOfPlaybook(operator, playbookId)).toEqual([]);
  });
});

describe("POST /api/admin/playbooks/:id/members/:userId/remove", () => {
  it("removes an editor and switches the invite link off, as the owner's removal does", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const token = await seedInviteLink({ playbookId });

    const response = await act(operator, `/playbooks/${playbookId}/members/${editor.id}/remove`);

    expect(response.status).toBe(204);
    expect((await callApi(`/playbooks/${playbookId}`, { as: editor })).status).toBe(404);
    expect((await callApi(`/join/${token}`, { as: editor, method: "POST" })).status).toBe(404);
    expect(await actionsOfPlaybook(operator, playbookId)).toMatchObject([
      { action: "remove-member", account: { id: editor.id }, reason: REASON },
    ]);
  });

  it("answers 400 owner_not_removable for the owner", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/members/${owner.id}/remove`);

    expect(response.status).toBe(400);
    expect(await response.json<ApiErrorResponse>()).toEqual({ error: "owner_not_removable" });
  });
});

describe("POST /api/admin/playbooks/:id/invite-link/revoke", () => {
  it("switches the invite link off", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const token = await seedInviteLink({ playbookId });

    const response = await act(operator, `/playbooks/${playbookId}/invite-link/revoke`);

    expect(response.status).toBe(204);
    expect((await callApi(`/join/${token}`, { as: coach, method: "POST" })).status).toBe(404);
    expect(await actionsOfPlaybook(operator, playbookId)).toMatchObject([
      { action: "revoke-invite-link", account: null, reason: REASON },
    ]);
  });

  it("answers 404 and records nothing when the link is off already", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/invite-link/revoke`);

    expect(response.status).toBe(404);
    expect(await actionsOfPlaybook(operator, playbookId)).toEqual([]);
  });
});

describe("POST /api/admin/playbooks/:id/view-link/revoke", () => {
  it("switches the players' link off, so the address a player has stops opening", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await seedSnapshot({ playbookId, items: [] });
    const { token } = await createViewLink(owner, playbookId);

    const response = await act(operator, `/playbooks/${playbookId}/view-link/revoke`);

    expect(response.status).toBe(204);
    expect((await callView(`/${token}/snapshot.json`)).status).toBe(404);
    expect(await actionsOfPlaybook(operator, playbookId)).toMatchObject([
      { action: "revoke-view-link", reason: REASON },
    ]);
  });

  it("answers 404 when the link is off already", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const response = await act(operator, `/playbooks/${playbookId}/view-link/revoke`);

    expect(response.status).toBe(404);
  });
});

describe("POST /api/admin/playbooks/:id/delete", () => {
  it("deletes the playbook with its published images and records it under its code and its owner", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const code = drawCode();
    const playbookId = await seedPlaybook({ ownerId: owner.id, code });
    const imageKey = imageKeyOf(playbookId, crypto.randomUUID(), 1);
    await seedSnapshot({
      playbookId,
      items: [{ playId: crypto.randomUUID(), title: "Mesh", notes: "", version: 1, imageKey }],
    });

    const response = await act(operator, `/playbooks/${playbookId}/delete`);

    expect(response.status).toBe(204);
    expect((await callApi(`/playbooks/${playbookId}`, { as: owner })).status).toBe(404);
    expect(await env.SNAPSHOTS.get(imageKey)).toBeNull();
    expect(await actionsOfAccount(operator, owner.id)).toMatchObject([
      {
        action: "delete-playbook",
        account: { id: owner.id },
        playbook: { id: playbookId, code },
        reason: REASON,
      },
    ]);
  });
});

describe("GET /api/admin/actions", () => {
  it("lists what the operator did, the latest first, with how many lines there are", async () => {
    const operator = await signInUnlockedOperator();
    const first = await signInUser("First");
    const second = await signInUser("Second");
    await act(operator, `/accounts/${first.id}/sign-out`);
    await act(operator, `/accounts/${second.id}/sign-out`);

    const response = await callApi("/admin/actions", { as: operator });

    expect(response.status).toBe(200);
    const { actions, total } = await response.json<AdminActionsResponse>();
    expect(actions.slice(0, 2).map(({ account }) => account?.id)).toEqual([second.id, first.id]);
    expect(total).toBeGreaterThanOrEqual(2);
  });

  it("keeps the line of a deleted account without its name", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    await act(operator, `/accounts/${coach.id}/delete`, { playbookIds: [] });

    const response = await callApi("/admin/actions", { as: operator });

    const { actions } = await response.json<AdminActionsResponse>();
    expect(actions.find(({ account }) => account?.id === coach.id)).toMatchObject({
      action: "delete-account",
      account: { id: coach.id, name: null, handle: null },
    });
  });
});
