import { describe, expect, it } from "vitest";
import { addressForExternalBrowser, detectInAppBrowser } from "./in-app-browser";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko)";

describe("detectInAppBrowser", () => {
  it.each([
    ["Safari on an iPhone", `${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`, null],
    ["Chrome on an iPhone", `${IPHONE} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`, null],
    ["Chrome on Android", `${ANDROID} Chrome/131.0.0.0 Mobile Safari/537.36`, null],
    [
      "Chrome on a Mac",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      null,
    ],
    ["LINE on an iPhone", `${IPHONE} Mobile/15E148 Safari Line/14.19.0`, "line"],
    [
      "LINE on Android",
      "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.19.0/IAB",
      "line",
    ],
    ["Instagram on an iPhone", `${IPHONE} Mobile/15E148 Instagram 358.0.0.27.96`, "other"],
    [
      "Facebook on Android",
      `${ANDROID} Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.0;]`,
      "other",
    ],
    [
      "a page inside an Android app",
      "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
      "other",
    ],
    ["a page inside an iPhone app that names no browser", `${IPHONE} Mobile/15E148`, "other"],
  ])("says of %s: %s", (_, userAgent, expected) => {
    expect(detectInAppBrowser(userAgent)).toBe(expected);
  });
});

describe("addressForExternalBrowser", () => {
  it("keeps the path and the query of the page and adds LINE's parameter", () => {
    expect(addressForExternalBrowser("https://airraid.example/join/abc?utm_source=line")).toBe(
      "https://airraid.example/join/abc?utm_source=line&openExternalBrowser=1",
    );
  });
});
