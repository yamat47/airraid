import { describe, expect, it } from "vitest";
import { isApiErrorCode, PlayVersionText } from "./api";

describe("PlayVersionText", () => {
  it.each([
    ["1", 1],
    ["42", 42],
  ])("reads %j as %s", (text, version) => {
    expect(PlayVersionText.parse(text)).toBe(version);
  });

  it.each(["0", "-1", "1.5", "1e0", "0x1", " 1", "01", "one", "", undefined])(
    "rejects %j, which is not a positive integer written plainly",
    (text) => {
      expect(PlayVersionText.safeParse(text).success).toBe(false);
    },
  );
});

describe("isApiErrorCode", () => {
  it.each([
    ["not_found", true],
    ["Malformed JSON in request body", false],
    [undefined, false],
  ])("answers for %j: %s", (value, expected) => {
    expect(isApiErrorCode(value)).toBe(expected);
  });
});
