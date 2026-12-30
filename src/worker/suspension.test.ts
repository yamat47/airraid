import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type {
  AdminAccountResponse,
  AdminOverviewResponse,
  AdminPlaybookResponse,
} from "../shared/admin";
import type { ApiErrorResponse, PlaybookListResponse } from "../shared/api";
import { callApi, callView } from "./test-support/api";
import { signInUnlockedOperator } from "./test-support/operator";
import { readPlaybook, seedInviteLink, seedPlay, seedPlaybook } from "./test-support/playbooks";
import { signInUser, type TestUser } from "./test-support/users";
import { createViewLink } from "./test-support/view-links";

const REASON = "Reported for what its link shows";

// The counts are of the whole table, which the other tests of this file write to as well, so a
// test reads them before and after what it does.
async function readOverview(operator: TestUser): Promise<AdminOverviewResponse> {
  const response = await callApi("/admin/overview", { as: operator });
  return response.json<AdminOverviewResponse>();
}

function act(operator: TestUser, path: string): Promise<Response> {
  return callApi(`/admin${path}`, { as: operator, method: "POST", body: { reason: REASON } });
}

async function recordedActions(column: "account_id" | "playbook_id", id: string) {
  const { results } = await env.DB.prepare(
    `select action, reason from operator_actions where ${column} = ? order by created_at, action`,
  )
    .bind(id)
    .all();
  return results;
}

describe("a suspended account", () => {
  it("is refused everything behind the sign-in, its own deletion included", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    const playbookId = await seedPlaybook({ ownerId: coach.id });

    const suspended = await act(operator, `/accounts/${coach.id}/suspend`);

    expect(suspended.status).toBe(204);
    const refusals = await Promise.all([
      callApi("/me", { as: coach }),
      callApi("/playbooks", { as: coach }),
      callApi(`/playbooks/${playbookId}`, { as: coach }),
      callApi("/playbooks", { as: coach, method: "POST", body: { title: "Another" } }),
      callApi("/me", { as: coach, method: "DELETE", body: { playbooks: [] } }),
    ]);
    for (const response of refusals) {
      expect(response.status).toBe(403);
      expect(await response.json<ApiErrorResponse>()).toEqual({ error: "account_suspended" });
    }
  });

  it("leaves its playbook to the other coaches and to the players", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const { token } = await createViewLink(owner, playbookId);

    await act(operator, `/accounts/${owner.id}/suspend`);

    expect((await callApi(`/playbooks/${playbookId}`, { as: editor })).status).toBe(200);
    // 404 would be the link reading as gone; a playbook that was never published answers 200
    // with no snapshot.
    expect((await callView(`/${token}/snapshot.json`)).status).not.toBe(404);
  });

  it("is used again once the suspension is lifted, and both are recorded", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    await act(operator, `/accounts/${coach.id}/suspend`);

    const lifted = await act(operator, `/accounts/${coach.id}/unsuspend`);

    expect(lifted.status).toBe(204);
    expect((await callApi("/me", { as: coach })).status).toBe(200);
    expect(await recordedActions("account_id", coach.id)).toEqual([
      { action: "suspend-account", reason: REASON },
      { action: "lift-account-suspension", reason: REASON },
    ]);
  });

  it("shows as suspended on the operator's pages", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");
    const before = Date.now();
    const overviewBefore = await readOverview(operator);

    await act(operator, `/accounts/${coach.id}/suspend`);

    const account = await callApi(`/admin/accounts/${coach.id}`, { as: operator });
    expect((await account.json<AdminAccountResponse>()).account.suspendedAt).toBeGreaterThanOrEqual(
      before,
    );
    expect((await readOverview(operator)).suspendedAccounts).toBe(
      overviewBefore.suspendedAccounts + 1,
    );
  });

  it("answers 404 to suspending twice and to lifting what is not suspended, and records neither", async () => {
    const operator = await signInUnlockedOperator();
    const coach = await signInUser("Coach");

    const liftedFirst = await act(operator, `/accounts/${coach.id}/unsuspend`);
    await act(operator, `/accounts/${coach.id}/suspend`);
    const suspendedAgain = await act(operator, `/accounts/${coach.id}/suspend`);

    expect(liftedFirst.status).toBe(404);
    expect(suspendedAgain.status).toBe(404);
    expect(await recordedActions("account_id", coach.id)).toHaveLength(1);
  });
});

describe("a suspended playbook", () => {
  it("is read by its coaches and changed by none of them", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    const playId = await seedPlay({ playbookId, position: 0 });

    const suspended = await act(operator, `/playbooks/${playbookId}/suspend`);

    expect(suspended.status).toBe(204);
    const read = await readPlaybook(playbookId, editor);
    expect(read.playbook.suspendedAt).not.toBeNull();
    expect(read.plays.map(({ id }) => id)).toEqual([playId]);
    const changes = await Promise.all([
      callApi(`/playbooks/${playbookId}`, { as: owner, method: "PATCH", body: { title: "New" } }),
      callApi(`/playbooks/${playbookId}/plays`, { as: editor, method: "POST", body: {} }),
      callApi(`/playbooks/${playbookId}/view-link`, { as: owner, method: "POST" }),
      callApi(`/playbooks/${playbookId}/invite-link`, { as: owner, method: "POST" }),
      callApi(`/playbooks/${playbookId}/duplicate`, { as: editor, method: "POST" }),
      callApi(`/playbooks/${playbookId}/owner`, {
        as: owner,
        method: "PUT",
        body: { userId: editor.id },
      }),
    ]);
    for (const response of changes) {
      expect(response.status).toBe(403);
      expect(await response.json<ApiErrorResponse>()).toEqual({ error: "playbook_suspended" });
    }
  });

  it("is listed for its coaches with the time it was suspended", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    await act(operator, `/playbooks/${playbookId}/suspend`);

    const list = await callApi("/playbooks", { as: owner });
    const { playbooks } = await list.json<PlaybookListResponse>();
    expect(
      playbooks.map(({ id, suspendedAt }) => ({ id, isSuspended: suspendedAt !== null })),
    ).toEqual([{ id: playbookId, isSuspended: true }]);
  });

  it("stops the players' link and the invite link, which open again when it is lifted", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const newcomer = await signInUser("Newcomer");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const { token: viewToken } = await createViewLink(owner, playbookId);
    const inviteToken = await seedInviteLink({ playbookId });
    const openedBefore = await callView(`/${viewToken}/snapshot.json`);

    await act(operator, `/playbooks/${playbookId}/suspend`);

    expect((await callView(`/${viewToken}/snapshot.json`)).status).toBe(404);
    expect((await callApi(`/join/${inviteToken}`, { as: newcomer })).status).toBe(404);
    expect((await callApi(`/join/${inviteToken}`, { as: newcomer, method: "POST" })).status).toBe(
      404,
    );

    const lifted = await act(operator, `/playbooks/${playbookId}/unsuspend`);

    expect(lifted.status).toBe(204);
    expect((await callView(`/${viewToken}/snapshot.json`)).status).toBe(openedBefore.status);
    expect((await callApi(`/join/${inviteToken}`, { as: newcomer })).status).toBe(200);
  });

  it("lets a coach leave it and its owner delete it", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const editor = await signInUser("Editor");
    const playbookId = await seedPlaybook({ ownerId: owner.id, editorIds: [editor.id] });
    await act(operator, `/playbooks/${playbookId}/suspend`);

    const left = await callApi(`/playbooks/${playbookId}/membership`, {
      as: editor,
      method: "DELETE",
    });
    const deleted = await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    expect(left.status).toBe(204);
    expect(deleted.status).toBe(204);
  });

  it("stays suspended when its owner deletes it and restores it", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    await act(operator, `/playbooks/${playbookId}/suspend`);
    await callApi(`/playbooks/${playbookId}`, { as: owner, method: "DELETE" });

    const restored = await callApi(`/deleted-playbooks/${playbookId}/restore`, {
      as: owner,
      method: "POST",
    });

    expect(restored.status).toBeLessThan(300);
    expect((await readPlaybook(playbookId, owner)).playbook.suspendedAt).not.toBeNull();
  });

  it("is recorded with its owner, and shows as suspended on the operator's pages", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });
    const overviewBefore = await readOverview(operator);

    await act(operator, `/playbooks/${playbookId}/suspend`);

    const response = await callApi(`/admin/playbooks/${playbookId}`, { as: operator });
    const { playbook, actions } = await response.json<AdminPlaybookResponse>();
    expect(playbook.suspendedAt).not.toBeNull();
    expect(
      actions.map(({ action, account, reason }) => ({ action, account: account?.id, reason })),
    ).toEqual([{ action: "suspend-playbook", account: owner.id, reason: REASON }]);
    expect((await readOverview(operator)).suspendedPlaybooks).toBe(
      overviewBefore.suspendedPlaybooks + 1,
    );
  });

  it("answers 404 to suspending twice and to lifting what is not suspended, and records neither", async () => {
    const operator = await signInUnlockedOperator();
    const owner = await signInUser("Owner");
    const playbookId = await seedPlaybook({ ownerId: owner.id });

    const liftedFirst = await act(operator, `/playbooks/${playbookId}/unsuspend`);
    await act(operator, `/playbooks/${playbookId}/suspend`);
    const suspendedAgain = await act(operator, `/playbooks/${playbookId}/suspend`);

    expect(liftedFirst.status).toBe(404);
    expect(suspendedAgain.status).toBe(404);
    expect(await recordedActions("playbook_id", playbookId)).toHaveLength(1);
  });
});
