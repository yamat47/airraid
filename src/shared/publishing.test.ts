import { describe, expect, it } from "vitest";
import { hasUnpublishedChanges } from "./publishing";

const mesh = { id: "mesh", version: 2 };
const smash = { id: "smash", version: 1 };
const published = [
  { playId: "mesh", version: 2 },
  { playId: "smash", version: 1 },
];

describe("hasUnpublishedChanges", () => {
  it.each([
    ["nothing was published", [mesh, smash], null, true],
    ["the plays are the ones published, in the same order", [mesh, smash], published, false],
    ["no play exists and the snapshot is empty", [], [], false],
    ["a play was saved since", [{ ...mesh, version: 3 }, smash], published, true],
    ["the plays were reordered", [smash, mesh], published, true],
    ["a play was added", [mesh, smash, { id: "flood", version: 1 }], published, true],
    ["a play was deleted", [mesh], published, true],
    ["a play was replaced by another", [mesh, { id: "flood", version: 1 }], published, true],
  ] as const)("when %s, answers %s", (_case, plays, snapshotItems, expected) => {
    expect(hasUnpublishedChanges(plays, snapshotItems)).toBe(expected);
  });
});
