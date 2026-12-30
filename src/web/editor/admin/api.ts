// The operator's side of the API in src/shared/admin.ts. A search travels in the body of a POST:
// what is searched for is an email address or the address of a link, and the address of a request
// is kept in logs.

import type {
  AdminAccountResponse,
  AdminAccountsResponse,
  AdminOverviewResponse,
  AdminPlaybookResponse,
  AdminPlaybooksResponse,
  SearchAdminRequest,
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
