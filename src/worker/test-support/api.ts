import { SELF } from "cloudflare:test";
import type { TestUser } from "./users";

type CallApiOptions = {
  /** The signed-in caller. Omitted, the request carries no session. */
  readonly as?: TestUser;
  readonly method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  readonly body?: unknown;
};

// Sends a request through the whole Worker, as the browser would.
export function callApi(
  path: string,
  { as, method = "GET", body }: CallApiOptions = {},
): Promise<Response> {
  const headers = new Headers();
  if (as !== undefined) headers.set("cookie", as.cookie);
  if (body !== undefined) headers.set("content-type", "application/json");

  return SELF.fetch(`https://airraid.test/api${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

type CallViewOptions = {
  /** The Cookie header, for the unlock cookie a previous answer set. */
  readonly cookie?: string;
  readonly method?: "GET" | "POST";
  readonly body?: unknown;
};

// Sends a request under /v/<token>, as the view page would, without a session.
export function callView(
  path: string,
  { cookie, method = "GET", body }: CallViewOptions = {},
): Promise<Response> {
  const headers = new Headers();
  if (cookie !== undefined) headers.set("cookie", cookie);
  if (body !== undefined) headers.set("content-type", "application/json");

  return SELF.fetch(`https://airraid.test/v${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

// Uploads bytes as the diagram image of a play, the request the publish flow sends after rendering.
// A stream goes out without a Content-Length, as a chunked upload does.
export function uploadSnapshotImage(
  playbookId: string,
  playId: string,
  version: number,
  bytes: Uint8Array | ReadableStream<Uint8Array>,
  { as, contentType = "image/png" }: { readonly as: TestUser; readonly contentType?: string },
): Promise<Response> {
  return SELF.fetch(
    `https://airraid.test/api/playbooks/${playbookId}/snapshot-images/${playId}?version=${version}`,
    {
      method: "PUT",
      headers: { cookie: as.cookie, "content-type": contentType },
      body: bytes,
    },
  );
}
