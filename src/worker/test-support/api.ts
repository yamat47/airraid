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
