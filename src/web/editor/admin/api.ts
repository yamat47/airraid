// The operator's side of the API in src/shared/admin.ts. A search travels in the body of a POST:
// what is searched for is an email address or the address of a link, and the address of a request
// is kept in logs.

import type {
  AddAdminMemberRequest,
  AdminAccountResponse,
  AdminAccountsResponse,
  AdminActionRequest,
  AdminActionsResponse,
  AdminOverviewResponse,
  AdminPlaybookResponse,
  AdminPlaybooksResponse,
  DeleteAdminAccountRequest,
  SearchAdminRequest,
  TransferAdminPlaybookRequest,
  UnlockAdminRequest,
} from "../../../shared/admin";
import { apiPath, requestJson, requestNoContent } from "../api";

export function getAdminSession(signal?: AbortSignal): Promise<void> {
  return requestNoContent("/admin/session", { signal });
}

export function unlockAdmin(body: UnlockAdminRequest): Promise<void> {
  return requestNoContent("/admin/unlock", { method: "POST", body });
}

export function getAdminOverview(signal?: AbortSignal): Promise<AdminOverviewResponse> {
  return requestJson("/admin/overview", { signal });
}

export function searchAdminAccounts(
  body: SearchAdminRequest,
  signal?: AbortSignal,
): Promise<AdminAccountsResponse> {
  return requestJson("/admin/accounts/search", { method: "POST", body, signal });
}

export function getAdminAccount(
  userId: string,
  signal?: AbortSignal,
): Promise<AdminAccountResponse> {
  return requestJson(apiPath`/admin/accounts/${userId}`, { signal });
}

export function searchAdminPlaybooks(
  body: SearchAdminRequest,
  signal?: AbortSignal,
): Promise<AdminPlaybooksResponse> {
  return requestJson("/admin/playbooks/search", { method: "POST", body, signal });
}

export function getAdminPlaybook(
  playbookId: string,
  signal?: AbortSignal,
): Promise<AdminPlaybookResponse> {
  return requestJson(apiPath`/admin/playbooks/${playbookId}`, { signal });
}

export function getAdminActions(page: number, signal?: AbortSignal): Promise<AdminActionsResponse> {
  return requestJson(apiPath`/admin/actions?page=${page}`, { signal });
}

export function signOutAdminAccount(userId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/accounts/${userId}/sign-out`, { method: "POST", body });
}

export function deleteAdminAccount(userId: string, body: DeleteAdminAccountRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/accounts/${userId}/delete`, { method: "POST", body });
}

export function transferAdminPlaybook(
  playbookId: string,
  body: TransferAdminPlaybookRequest,
): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/owner`, { method: "POST", body });
}

export function addAdminMember(playbookId: string, body: AddAdminMemberRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/members`, {
    method: "POST",
    body,
  });
}

export function removeAdminMember(
  playbookId: string,
  userId: string,
  body: AdminActionRequest,
): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/members/${userId}/remove`, {
    method: "POST",
    body,
  });
}

export function revokeAdminInviteLink(playbookId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/invite-link/revoke`, {
    method: "POST",
    body,
  });
}

export function revokeAdminViewLink(playbookId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/view-link/revoke`, {
    method: "POST",
    body,
  });
}

export function suspendAdminAccount(accountId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/accounts/${accountId}/suspend`, { method: "POST", body });
}

export function unsuspendAdminAccount(accountId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/accounts/${accountId}/unsuspend`, {
    method: "POST",
    body,
  });
}

export function suspendAdminPlaybook(playbookId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/suspend`, {
    method: "POST",
    body,
  });
}

export function unsuspendAdminPlaybook(
  playbookId: string,
  body: AdminActionRequest,
): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/unsuspend`, {
    method: "POST",
    body,
  });
}

export function deleteAdminPlaybook(playbookId: string, body: AdminActionRequest): Promise<void> {
  return requestNoContent(apiPath`/admin/playbooks/${playbookId}/delete`, { method: "POST", body });
}
