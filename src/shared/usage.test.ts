import { describe, expect, it } from "vitest";
import { needsConsent, recordedAddress, recordedReferrer, screenOf } from "./usage";

describe("screenOf", () => {
  it.each([
    ["/", "landing"],
    ["/playbooks", "playbooks"],
    ["/playbooks/", "playbooks"],
    ["/playbooks/pb_1", "playbook_view"],
    ["/playbooks/pb_1/edit", "playbook_edit"],
    ["/playbooks/pb_1/print", "playbook_print"],
    ["/profile", "settings"],
    ["/profile/delete", "delete_account"],
    ["/join/abc-123", "join"],
    ["/v/abc_DEF-123", "shared_view"],
    ["/v/abc_DEF-123/print", "shared_print"],
    ["/p/abc_DEF-123", "shared_play"],
    ["/sample", "sample_view"],
    ["/sample/edit", "sample_edit"],
    ["/admin", "operator"],
    ["/admin/accounts/42", "operator"],
    ["/playbooks/pb_1/edit/more", "unknown"],
    ["/nowhere", "unknown"],
  ])("calls %s the screen %s", (pathname, screen) => {
    expect(screenOf(pathname)).toBe(screen);
  });
});

describe("recordedAddress", () => {
  it.each([
    ["https://airraid.test/v/abc_DEF-123#play-1", "https://airraid.test/v/[token]"],
    ["https://airraid.test/v/abc_DEF-123/print", "https://airraid.test/v/[token]/print"],
    ["https://airraid.test/join/abc-123", "https://airraid.test/join/[token]"],
    ["https://airraid.test/p/abc_DEF-123", "https://airraid.test/p/[token]"],
    [
      "https://airraid.test/playbooks/pb_1/edit?play=p_2",
      "https://airraid.test/playbooks/[id]/edit",
    ],
    ["https://airraid.test/admin/playbooks/ABCDEF", "https://airraid.test/admin"],
    ["https://airraid.test/v/abc/def/ghi", "https://airraid.test/[unknown]"],
  ])("records %s as %s", (address, recorded) => {
    expect(recordedAddress(new URL(address))).toBe(recorded);
  });

  it("keeps what names the campaign a visit came by and drops the rest of the query", () => {
    const address = new URL(
      "https://airraid.test/?utm_source=x&utm_medium=social&q=secret&gclid=abc#top",
    );

    expect(recordedAddress(address)).toBe(
      "https://airraid.test/?utm_source=x&utm_medium=social&gclid=abc",
    );
  });
});

describe("recordedReferrer", () => {
  it("keeps the address of another site", () => {
    expect(recordedReferrer("https://www.google.com/", "https://airraid.test")).toBe(
      "https://www.google.com/",
    );
  });

  it("records a page of the site as its screen", () => {
    expect(recordedReferrer("https://airraid.test/v/abc_DEF-123", "https://airraid.test")).toBe(
      "https://airraid.test/v/[token]",
    );
  });

  it("records nothing for a visit that came from no page", () => {
    expect(recordedReferrer("", "https://airraid.test")).toBe("");
  });
});

describe("needsConsent", () => {
  it.each([
    ["Asia/Tokyo", false],
    ["America/New_York", false],
    ["Europe/Paris", true],
    ["Europe/London", true],
    ["Europe/Zurich", true],
    ["Atlantic/Reykjavik", true],
    ["Asia/Nicosia", true],
    ["Indian/Reunion", true],
    ["UTC", true],
    ["Etc/GMT+9", true],
    [undefined, true],
  ])("says of a browser in %s: %s", (timeZone, expected) => {
    expect(needsConsent(timeZone)).toBe(expected);
  });
});
