// The editor's side of the JSON API in src/shared/api.ts. Every function sends one request and
// throws ApiError for an answer that is not the success shape, so a page handles failures in one
// place.

import type {
  ApiErrorCode,
  CreatePlaybookRequest,
  CreatePlayRequest,
  CreateSnapshotRequest,
  CreateTagRequest,
  CreateTemplateRequest,
  CreateViewLinkRequest,
  DeleteAccountRequest,
  DuplicatePlaybookResponse,
  HandleSuggestionsResponse,
  InvitationResponse,
  InviteLinkResponse,
  JoinResponse,
  MembersResponse,
  OwnedPlaybooksResponse,
  PatchPlayRequest,
  PatchTemplateRequest,
  Play,
  PlaybookEventsResponse,
  PlaybookListResponse,
  PlaybookResponse,
  PlayLinkResponse,
  PlayLinksResponse,
  PlayResponse,
  PlaysResponse,
  PlayTagsResponse,
  PlayTemplate,
  ProfileResponse,
  PublishPlanResponse,
  RenamePlaybookRequest,
  RenamePlaybookResponse,
  ReorderPlaysRequest,
  RestorePlaybookResponse,
  SetPlayHiddenRequest,
  SetPlayTagsRequest,
  SnapshotImageResponse,
  SnapshotResponse,
  TagResponse,
  TemplateResponse,
  TransferPlaybookRequest,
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
export function apiPath(
  parts: TemplateStringsArray,
  ...params: readonly (string | number)[]
): string {
  return String.raw({ raw: parts }, ...params.map((param) => encodeURIComponent(param)));
}

/** Carries one request to the API and answers what came back. `path` is the part after /api. */
export type ApiTransport = (path: string, init: RequestInit) => Promise<Response>;

// The API is the Worker's, on the page's own origin with the session cookie. The sample has its
// own in the page and puts it here before the first request (src/web/sample/startSample.ts).
let transport: ApiTransport = (path, init) => fetch(`/api${path}`, init);
let isInPage = false;

/** Sends every request after this one through `next`. For an entry to call before it renders. */
export function setApiTransport(next: ApiTransport): void {
  transport = next;
  isInPage = true;
}

/**
 * Whether the API answers in the page and not on the page's origin. A path under /api is then
 * no address: an `img` cannot be given one, and what it shows has to be read through the client.
 */
export function isApiInPage(): boolean {
  return isInPage;
}

async function send(
  path: string,
  { method = "GET", body, signal, keepalive = false }: SendOptions = {},
) {
  return transport(path, {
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

export async function requestJson<T>(path: string, options?: SendOptions): Promise<T> {
  const response = await send(path, options);
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

export async function requestNoContent(path: string, options?: SendOptions): Promise<void> {
  const response = await send(path, options);
  if (!response.ok) throw await toApiError(response);
}

export function getProfile(signal?: AbortSignal): Promise<ProfileResponse> {
  return requestJson("/me", { signal });
}

export function updateProfile(body: UpdateProfileRequest): Promise<ProfileResponse> {
  return requestJson("/me", { method: "PUT", body });
}

export function getHandleSuggestions(signal?: AbortSignal): Promise<HandleSuggestionsResponse> {
  return requestJson("/me/handle-suggestions", { signal });
}

/** The playbooks the caller owns, with the other members in them. */
export function getOwnedPlaybooks(signal?: AbortSignal): Promise<OwnedPlaybooksResponse> {
  return requestJson("/me/owned-playbooks", { signal });
}

export function deleteAccount(body: DeleteAccountRequest): Promise<void> {
  return requestNoContent("/me", { method: "DELETE", body });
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

/** Takes the playbook out of use. Its owner can restore it for 30 days. */
export function deletePlaybook(playbookId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}`, { method: "DELETE" });
}

export function restorePlaybook(playbookId: string): Promise<RestorePlaybookResponse> {
  return requestJson(apiPath`/deleted-playbooks/${playbookId}/restore`, { method: "POST" });
}

/** Removes a deleted playbook for good. */
export function removeDeletedPlaybook(playbookId: string): Promise<void> {
  return requestNoContent(apiPath`/deleted-playbooks/${playbookId}`, { method: "DELETE" });
}

/** Answers the copy, which is the caller's own. */
export function duplicatePlaybook(playbookId: string): Promise<DuplicatePlaybookResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/duplicate`, { method: "POST" });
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

/** How a save that carries the version it was made on ended. */
export type PatchResult<Row> =
  | { readonly outcome: "saved"; readonly row: Row }
  // Another editor saved first; `row` is theirs (docs/design.md, "Conflicts").
  | { readonly outcome: "conflict"; readonly row: Row }
  // The row is not there any more: deleted, or the caller is no longer in its playbook.
  | { readonly outcome: "gone" };

// The PATCH of a play and of a template: the row comes back under `key`, saved or, with 409, as
// the other editor left it.
async function patchVersioned<Answer, Key extends keyof Answer>(
  path: string,
  key: Key,
  body: unknown,
  keepalive: boolean,
): Promise<PatchResult<Answer[Key]>> {
  const response = await send(path, { method: "PATCH", body, keepalive });
  if (response.ok || response.status === 409) {
    const answer = (await response.json()) as Answer;
    return { outcome: response.ok ? "saved" : "conflict", row: answer[key] };
  }
  if (response.status === 404) return { outcome: "gone" };
  throw await toApiError(response);
}

export function patchPlay(
  playId: string,
  body: PatchPlayRequest,
  { keepalive = false }: Pick<SendOptions, "keepalive"> = {},
): Promise<PatchResult<Play>> {
  return patchVersioned<PlayResponse, "play">(apiPath`/plays/${playId}`, "play", body, keepalive);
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

export function patchTemplate(
  templateId: string,
  body: PatchTemplateRequest,
  { keepalive = false }: Pick<SendOptions, "keepalive"> = {},
): Promise<PatchResult<PlayTemplate>> {
  const path = apiPath`/templates/${templateId}`;
  return patchVersioned<TemplateResponse, "template">(path, "template", body, keepalive);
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

/** Takes the caller, an editor, out of the playbook. */
export function leavePlaybook(playbookId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}/membership`, { method: "DELETE" });
}

/** Makes another member of the playbook its owner. The caller stays in it as an editor. */
export function transferPlaybook(playbookId: string, body: TransferPlaybookRequest): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}/owner`, { method: "PUT", body });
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

/** What the invite link invites the caller to, before they join. */
export function getInvitation(token: string, signal?: AbortSignal): Promise<InvitationResponse> {
  return requestJson(apiPath`/join/${token}`, { signal });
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

export function getPlayLinks(playbookId: string, signal?: AbortSignal): Promise<PlayLinksResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/play-links`, { signal });
}

export function createPlayLink(playbookId: string, playId: string): Promise<PlayLinkResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/play-links/${playId}`, { method: "PUT" });
}

export function revokePlayLink(playbookId: string, playId: string): Promise<void> {
  return requestNoContent(apiPath`/playbooks/${playbookId}/play-links/${playId}`, {
    method: "DELETE",
  });
}

/** Sends the card of a play link at one version of the play: a PNG the browser drew. */
export async function uploadPlayCard(
  playbookId: string,
  playId: string,
  version: number,
  png: Blob,
): Promise<void> {
  const path = apiPath`/playbooks/${playbookId}/play-cards/${playId}?version=${version}`;
  const response = await transport(path, {
    method: "PUT",
    headers: { "content-type": "image/png" },
    body: png,
  });
  if (!response.ok) throw await toApiError(response);
}

export function getPublishPlan(playbookId: string): Promise<PublishPlanResponse> {
  return requestJson(apiPath`/playbooks/${playbookId}/publish-plan`);
}

// A request whose body is not JSON: the PNG the browser rendered.
export async function uploadSnapshotImage(
  playbookId: string,
  playId: string,
  version: number,
  png: Blob,
): Promise<SnapshotImageResponse> {
  const path = apiPath`/playbooks/${playbookId}/snapshot-images/${playId}?version=${version}`;
  const response = await transport(path, {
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

/** Where the image of a published play is, after /api. A version makes it one picture for good. */
export function snapshotImagePath(playbookId: string, playId: string, version: number): string {
  return apiPath`/playbooks/${playbookId}/snapshot-images/${playId}?v=${version}`;
}

/**
 * The image of a published play itself. A page whose API answers on its own origin gives the
 * address to an `img` and never calls this; the sample has no address a browser could ask.
 */
export async function getSnapshotImage(
  playbookId: string,
  playId: string,
  version: number,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await send(snapshotImagePath(playbookId, playId, version), { signal });
  if (!response.ok) throw await toApiError(response);
  return response.blob();
}

/** A page of the record of a playbook, the newest first; `before` is the `earlier` of the page before. */
export function getEvents(
  playbookId: string,
  before: number | null,
  signal?: AbortSignal,
): Promise<PlaybookEventsResponse> {
  const query = before === null ? "" : `?before=${before}`;
  return requestJson(`${apiPath`/playbooks/${playbookId}/events`}${query}`, { signal });
}
