import { SELF } from "cloudflare:test";
import type { PlayLink, PlayLinkResponse } from "../../shared/api";
import { callApi } from "./api";
import type { TestUser } from "./users";

// Turns the link of a published play on through the API, as the owner's dialog does.
export async function createPlayLink(
  owner: TestUser,
  playbookId: string,
  playId: string,
): Promise<PlayLink> {
  const response = await callApi(`/playbooks/${playbookId}/play-links/${playId}`, {
    as: owner,
    method: "PUT",
  });
  if (!response.ok) throw new Error(`the play link was not created: ${response.status}`);
  const { playLink } = await response.json<PlayLinkResponse>();
  return playLink;
}

// Sends a request under /p, as the page of a play link or a service that previews it would,
// without a session.
export function callPlayPage(path: string): Promise<Response> {
  return SELF.fetch(`https://airraid.test/p${path}`);
}

// Sends bytes as the card of a play link, the request the owner's dialog and the publish flow send
// after drawing it.
export function uploadPlayCard(
  playbookId: string,
  playId: string,
  version: number,
  bytes: Uint8Array,
  { as }: { readonly as: TestUser },
): Promise<Response> {
  return SELF.fetch(
    `https://airraid.test/api/playbooks/${playbookId}/play-cards/${playId}?version=${version}`,
    {
      method: "PUT",
      headers: { cookie: as.cookie, "content-type": "image/png" },
      body: bytes,
    },
  );
}

/** The key the Worker gives the card of a play at a version. */
export function cardKeyOf(playbookId: string, playId: string, version: number): string {
  return `snapshots/${playbookId}/${playId}/${version}-card.png`;
}
