import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { withVisitorAddress } from "./public-address";

const OLD_ORIGIN = "https://airraid.yamat47.workers.dev";
const RELAYED = { "x-airraid-host": "airraid.yamat47.me" };

describe("a page opened at the workers.dev address", () => {
  it.each([
    "/",
    "/join/some-token",
    "/v/some-token",
    "/v/some-token/print",
    "/sample",
    "/sample/print",
    "/playbooks/1?tag=a",
  ])("redirects %s to the same page at the public address", async (path) => {
    const response = await SELF.fetch(`${OLD_ORIGIN}${path}`, { redirect: "manual" });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`https://airraid.test${path}`);
  });

  it("is not redirected when the relay sent the request", async () => {
    const response = await SELF.fetch(`${OLD_ORIGIN}/join/some-token`, {
      headers: RELAYED,
      redirect: "manual",
    });

    expect(response.status).not.toBe(302);
  });
});

describe("the API at the workers.dev address", () => {
  it("still answers, for the pages that were open during the move", async () => {
    const response = await SELF.fetch(`${OLD_ORIGIN}/api/health`, { redirect: "manual" });

    expect(response.status).toBe(200);
  });
});

describe("withVisitorAddress", () => {
  it.each([
    ["the visitor and the relay", "203.0.113.1, 198.51.100.7", "203.0.113.1"],
    ["an address the visitor made up", "192.0.2.9, 203.0.113.1, 198.51.100.7", "203.0.113.1"],
    ["the relay alone", "198.51.100.7", null],
  ])("reads the visitor from a relayed header with %s", (_case, forwardedFor, expected) => {
    const request = new Request(`${OLD_ORIGIN}/api/auth/get-session`, {
      headers: { ...RELAYED, "x-forwarded-for": forwardedFor },
    });

    expect(withVisitorAddress(request).headers.get("x-forwarded-for")).toBe(expected);
  });

  it("leaves the header of a request that was not relayed as it is", () => {
    const request = new Request(`${OLD_ORIGIN}/api/auth/get-session`, {
      headers: { "x-forwarded-for": "203.0.113.1" },
    });

    expect(withVisitorAddress(request).headers.get("x-forwarded-for")).toBe("203.0.113.1");
  });
});
