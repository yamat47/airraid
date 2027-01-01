import { describe, expect, it } from "vitest";
import { redact } from "./monitoring";

describe("redact", () => {
  it.each([
    ["https://airraid.test/v/abc_DEF-123#play-1", "https://airraid.test/v/[token]#play-1"],
    ["GET /v/abc_DEF-123/snapshot.json", "GET /v/[token]/snapshot.json"],
    ["/api/join/abc-123", "/api/join/[token]"],
    ["GET /p/abc_DEF-123/card.png?v=2", "GET /p/[token]/card.png?v=2"],
    ["/playbooks/abc-123/edit", "/playbooks/abc-123/edit"],
  ])("takes the token of a link out of %s", (text, expected) => {
    expect(redact(text)).toBe(expected);
  });

  it("takes the parameters of a failed query out of its message", () => {
    const message = "Failed query: select ? from user\nparams: user@example.com,\nsecond line";

    expect(redact(message)).toBe("Failed query: select ? from user\nparams: [removed]");
  });

  it("takes the labels out of the description of an element", () => {
    const description = 'li > button.play[aria-label="Trips Right"][type="button"]';

    expect(redact(description)).toBe('li > button.play[aria-label][type="button"]');
  });

  it("reaches the strings nested in a report and keeps the other values", () => {
    const report = { level: "error", values: [{ url: "/v/abc-123", line: 4 }], user: undefined };

    expect(redact(report)).toEqual({
      level: "error",
      values: [{ url: "/v/[token]", line: 4 }],
      user: undefined,
    });
  });
});
