import type { ViewLink, ViewLinkResponse } from "../../shared/api";
import { callApi } from "./api";
import type { TestUser } from "./users";

// Creates the view link through the API, as the owner's share dialog does.
export async function createViewLink(
  owner: TestUser,
  playbookId: string,
  password?: string,
): Promise<ViewLink> {
  const response = await callApi(`/playbooks/${playbookId}/view-link`, {
    as: owner,
    method: "POST",
    body: password === undefined ? {} : { password },
  });
  const { viewLink } = await response.json<ViewLinkResponse>();
  if (viewLink === null) throw new Error("the view link was not created");
  return viewLink;
}

/** The unlock cookie of an answer, as the next request sends it back. */
export function unlockCookieOf(response: Response): string {
  const header = response.headers.get("set-cookie");
  if (header === null) throw new Error("no Set-Cookie header");
  return header.split(";")[0] ?? "";
}
