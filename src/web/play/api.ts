// The play page's side of the routes under /p/<token> (docs/design.md, "Play links"). The answer
// is a union rather than a thrown error: a link that leads to no play is a screen of its own.

import type { PublicPlayResponse } from "../../shared/api";

export type PlayResult =
  | { readonly status: "ready"; readonly play: PublicPlayResponse }
  /** No play is behind the link: it is unknown or off, or the play is not published any more. */
  | { readonly status: "gone" }
  | { readonly status: "failed" };

export async function fetchPlay(token: string, signal: AbortSignal): Promise<PlayResult> {
  let response: Response;
  try {
    response = await fetch(`/p/${encodeURIComponent(token)}/play.json`, { signal });
  } catch {
    return { status: "failed" };
  }
  if (response.status === 404) return { status: "gone" };
  if (!response.ok) return { status: "failed" };
  return { status: "ready", play: (await response.json()) as PublicPlayResponse };
}
