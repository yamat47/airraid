// The editor's side of the JSON API in src/shared/api.ts. Every function sends one request on the
// page's own origin with the session cookie, and throws ApiError for an answer that is not the
// success shape, so a page handles failures in one place.

import type {
  ApiErrorCode,
  CreatePlaybookRequest,
  CreatePlayRequest,
  CreateSnapshotRequest,
  CreateTagRequest,
  CreateTemplateRequest,
  CreateViewLinkRequest,
  InviteLinkResponse,
  JoinResponse,
  MembersResponse,
  PatchPlayRequest,
  PatchTemplateRequest,
  Play,
  PlaybookListResponse,
  PlaybookResponse,
  PlayConflictResponse,
  PlayResponse,
  PlaysResponse,
  PlayTagsResponse,
  PlayTemplate,
  ProfileResponse,
  PublishPlanResponse,
  RenamePlaybookRequest,
  RenamePlaybookResponse,
  ReorderPlaysRequest,
  SetPlayHiddenRequest,
  SetPlayTagsRequest,
  SnapshotImageResponse,
  SnapshotResponse,
  TagResponse,
  TemplateConflictResponse,
  TemplateResponse,
  UpdateProfileRequest,
  UpdateTagRequest,
  UpdateViewLinkRequest,
  ViewLinkResponse,
} from "../../shared/api";
import { isApiErrorCode } from "../../shared/api";

export class ApiError extends Error {
  readonly status: number;
  /** The code the answer carried, or "unknown" for an answer without one (a proxy page, no body). */
  readonly code: ApiErrorCode | "unknown";

  constructor(status: number, code: ApiErrorCode | "unknown") {
    super(`${status} ${code}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type SendOptions = {
  readonly method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  readonly body?: unknown;
  readonly signal?: AbortSignal | undefined;
  /** Lets the browser finish the request after the page is gone. Bodies over 64 KiB are refused. */
  readonly keepalive?: boolean;
};

// A path under /api with every parameter encoded. The parameters come from the URL the user opened
// (the invite token of /join/<token>, the playbook id), and the browser resolves a raw "..\" or "../"
// inside one, so without the encoding a crafted link aims the request at another route.
function apiPath(parts: TemplateStringsArray, ...params: readonly (string | number)[]): string {
  return String.raw({ raw: parts }, ...params.map((param) => encodeURIComponent(param)));
}

async function send(
  path: string,
  { method = "GET", body, signal, keepalive = false }: SendOptions = {},
) {
  return fetch(`/api${path}`, {
    method,
    signal: signal ?? null,
    keepalive,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
}

// A failed answer carries { error: <code> } (docs/design.md, "API"); anything else (a proxy page,
// an empty body) is reported under the status alone.
async function toApiError(response: Response): Promise<ApiError> {
  let code: ApiError["code"] = "unknown";
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      isApiErrorCode(body.error)
    ) {
      code = body.error;
    }
  } catch {
    // Not JSON, so the status is all there is.
  }
  return new ApiError(response.status, code);
}

async function requestJson<T>(path: string, options?: SendOptions): Promise<T> {
  const response = await send(path, options);
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

async function requestNoContent(path: string, options?: SendOptions): Promise<void> {
  const response = await send(path, options);
  if (!response.ok) throw await toApiError(response);
}

export function getProfile(signal?: AbortSignal): Promise<ProfileResponse> {
  return requestJson("/me", { signal });
}

export function updateProfile(body: UpdateProfileRequest): Promise<ProfileResponse> {
  return requestJson("/me", { method: "PUT", body });
}

export function getPlaybooks(signal?: AbortSignal): Promise<PlaybookListResponse> {
  return requestJson("/playbooks", { signal });
}

export function createPlaybook(body: CreatePlaybookRequest): Promise<PlaybookResponse> {
  return requestJson("/playbooks", { method: "POST", body });
}

export function renamePlaybook(
  playbookId: string,
  body: RenamePlaybookRequest,
): Promise<RenamePlaybookResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}`, { method: "PATCH", body });
}

export function deletePlaybook(playbookId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}`, { method: "DELETE" });
}

export function getPlaybook(playbookId: string, signal?: AbortSignal): Promise<PlaybookResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}`, { signal });
}

export function createPlay(playbookId: string, body: CreatePlayRequest): Promise<PlayResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/plays`, { method: "POST", body });
}

export function reorderPlays(
  playbookId: string,
  body: ReorderPlaysRequest,
): Promise<PlaysResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/play-order`, { method: "PUT", body });
}

export type PatchPlayResult =
  | { readonly outcome: "saved"; readonly play: Play }
  // Another editor saved first; `play` is their row (docs/design.md, "Conflicts").
  | { readonly outcome: "conflict"; readonly play: Play }
  // The play is not there any more: deleted, or the caller is no longer in its playbook.
  | { readonly outcome: "gone" };

export async function patchPlay(
  playId: string,
  body: PatchPlayRequest,
  { keepalive = false }: Pick<SendOptions, "keepalive"> = {},
): Promise<PatchPlayResult> {
  const response = await send(apiPath`/plays/${playId}`, { method: "PATCH", body, keepalive });
  if (response.ok) {
    const { play } = (await response.json()) as PlayResponse;
    return { outcome: "saved", play };
  }
  if (response.status === 409) {
    const { play } = (await response.json()) as PlayConflictResponse;
    return { outcome: "conflict", play };
  }
  if (response.status === 404) return { outcome: "gone" };
  throw await toApiError(response);
}

export function deletePlay(playId: string): Promise<void> {
  return requestNoContent(apiPath`/plays/${playId}`, { method: "DELETE" });
}

export function setPlayHidden(playId: string, body: SetPlayHiddenRequest): Promise<PlayResponse> {
  return requestJson(apiPath`/plays/${playId}/hidden`, { method: "PUT", body });
}

/** Answers the plays of the playbook in order, the restored one among them. */
export function restorePlay(playId: string): Promise<PlaysResponse> {
  return requestJson(apiPath`/deleted-plays/${playId}/restore`, { method: "POST" });
}

export function deletePlayForever(playId: string): Promise<void> {
  return requestNoContent(apiPath`/deleted-plays/${playId}`, { method: "DELETE" });
}

export function createTag(playbookId: string, body: CreateTagRequest): Promise<TagResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/tags`, { method: "POST", body });
}

export function updateTag(tagId: string, body: UpdateTagRequest): Promise<TagResponse> {
  return requestJson(apiPath`/tags/${tagId}`, { method: "PATCH", body });
}

export function deleteTag(tagId: string): Promise<void> {
  return requestNoContent(apiPath`/tags/${tagId}`, { method: "DELETE" });
}

/** Answers the tags the play carries from now on, in the playbook's order. */
export function setPlayTags(playId: string, body: SetPlayTagsRequest): Promise<PlayTagsResponse> {
  return requestJson(apiPath`/plays/${playId}/tags`, { method: "PUT", body });
}

export function createTemplate(
  playbookId: string,
  body: CreateTemplateRequest,
): Promise<TemplateResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/templates`, { method: "POST", body });
}

// The outcomes of patchPlay, for a template.
export type PatchTemplateResult =
  | { readonly outcome: "saved"; readonly template: PlayTemplate }
  | { readonly outcome: "conflict"; readonly template: PlayTemplate }
  | { readonly outcome: "gone" };

export async function patchTemplate(
  templateId: string,
  body: PatchTemplateRequest,
  { keepalive = false }: Pick<SendOptions, "keepalive"> = {},
): Promise<PatchTemplateResult> {
  const path = apiPath`/templates/${templateId}`;
  const response = await send(path, { method: "PATCH", body, keepalive });
  if (response.ok) {
    const { template } = (await response.json()) as TemplateResponse;
    return { outcome: "saved", template };
  }
  if (response.status === 409) {
    const { template } = (await response.json()) as TemplateConflictResponse;
    return { outcome: "conflict", template };
  }
  if (response.status === 404) return { outcome: "gone" };
  throw await toApiError(response);
}

export function deleteTemplate(templateId: string): Promise<void> {
  return requestNoContent(apiPath`/templates/${templateId}`, { method: "DELETE" });
}

export function getMembers(playbookId: string, signal?: AbortSignal): Promise<MembersResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/members`, { signal });
}

export function removeMember(playbookId: string, userId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}/members/${userId}`, {
    method: "DELETE",
  });
}

export function getInviteLink(
  playbookId: string,
  signal?: AbortSignal,
): Promise<InviteLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/invite-link`, { signal });
}

export function createInviteLink(playbookId: string): Promise<InviteLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/invite-link`, { method: "POST" });
}

export function revokeInviteLink(playbookId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}/invite-link`, { method: "DELETE" });
}

export function joinPlaybook(token: string): Promise<JoinResponse> {
  return requestJson(apiPath`/join/${token}`, { method: "POST" });
}

export function getViewLink(playbookId: string, signal?: AbortSignal): Promise<ViewLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/view-link`, { signal });
}

export function createViewLink(
  playbookId: string,
  body: CreateViewLinkRequest,
): Promise<ViewLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/view-link`, { method: "POST", body });
}

export function updateViewLink(
  playbookId: string,
  body: UpdateViewLinkRequest,
): Promise<ViewLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/view-link`, { method: "PATCH", body });
}

export function regenerateViewLink(playbookId: string): Promise<ViewLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/view-link/regenerate`, { method: "POST" });
}

export function revokeViewLink(playbookId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}/view-link`, { method: "DELETE" });
}

export function getPublishPlan(playbookId: string): Promise<PublishPlanResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/publish-plan`);
}

// The one request whose body is not JSON: the PNG the browser rendered.
export async function uploadSnapshotImage(
  playbookId: string,
  playId: string,
  version: number,
  png: Blob,
): Promise<SnapshotImageResponse> {
  const path = apiPath`/playbooks/${playbookId}/snapshot-images/${playId}?version=${version}`;
  const response = await fetch(`/api${path}`, {
    method: "PUT",
    headers: { "content-type": "image/png" },
    body: png,
  });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as SnapshotImageResponse;
}

export function createSnapshot(
  playbookId: string,
  body: CreateSnapshotRequest,
): Promise<SnapshotResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/snapshots`, { method: "POST", body });
}

export function getSnapshot(playbookId: string, signal?: AbortSignal): Promise<SnapshotResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/snapshot`, { signal });
}
