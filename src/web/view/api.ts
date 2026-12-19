// The view page's side of the routes under /v/<token> (docs/design.md, "The view page"). Each
// answer is a union rather than a thrown error: a locked link and a missing one are screens of
// their own, not failures, and the page switches on them.

import type { ApiErrorResponse, ViewSnapshotItem, ViewSnapshotResponse } from "../../shared/api";

export type SnapshotResult =
  | { readonly status: "ready"; readonly playbook: ViewSnapshotResponse }
  /** The link has a password and this browser has not entered it. */
  | { readonly status: "locked" }
  /** The link is unknown or revoked; the Worker does not say which. */
  | { readonly status: "gone" }
  | { readonly status: "failed" };

export type UnlockResult = "unlocked" | "wrong-password" | "too-many-attempts" | "gone" | "failed";

// The version is part of the URL because the Worker answers an image as immutable: a play published
// again gets a new URL, and the cached picture of the earlier publish is never shown for it.
export function imageUrl(token: string, item: ViewSnapshotItem): string {
  return `/v/${token}/img/${encodeURIComponent(item.playId)}?v=${item.version}`;
}

export async function fetchSnapshot(token: string, signal: AbortSignal): Promise<SnapshotResult> {
  let response: Response;
  try {
    response = await fetch(`/v/${token}/snapshot.json`, { signal });
  } catch {
    return { status: "failed" };
  }
  if (response.status === 401) return { status: "locked" };
  if (response.status === 404) return { status: "gone" };
  if (!response.ok) return { status: "failed" };
  return { status: "ready", playbook: (await response.json()) as ViewSnapshotResponse };
}

export async function unlock(token: string, password: string): Promise<UnlockResult> {
  let response: Response;
  try {
    response = await fetch(`/v/${token}/unlock`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
  } catch {
    return "failed";
  }
  if (response.ok) return "unlocked";
  if (response.status === 404) return "gone";
  if (response.status === 429) return "too-many-attempts";
  if (response.status === 401) {
    const body = (await response.json()) as ApiErrorResponse;
    if (body.error === "wrong_password") return "wrong-password";
  }
  return "failed";
}
