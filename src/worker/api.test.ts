import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("GET /api/health", () => {
  it("answers 200 with status ok", async () => {
    const response = await SELF.fetch("https://airraid.test/api/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("an unknown API path", () => {
  it("answers 404 with the API error shape", async () => {
    const response = await SELF.fetch("https://airraid.test/api/nothing-here");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });
});
