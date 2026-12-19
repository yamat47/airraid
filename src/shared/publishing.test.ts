import { describe, expect, it } from "vitest";
import { hasUnpublishedChanges } from "./publishing";

const mesh = { id: "mesh", version: 2 };
const smash = { id: "smash", version: 1 };
const published = [
  { playId: "mesh", version: 2 },
  { playId: "smash", version: 1 },
];

describe("hasUnpublishedChanges", () => {
  // The expected answer is the second column, where the title's second %s reads it.
  it.each([
    ["nothing was published", true, [mesh, smash], null],
    ["the plays are the ones published, in the same order", false, [mesh, smash], published],
    ["no play exists and the snapshot is empty", false, [], []],
    ["a play was saved since", true, [{ ...mesh, version: 3 }, smash], published],
    ["the plays were reordered", true, [smash, mesh], published],
    ["a play was added", true, [mesh, smash, { id: "flood", version: 1 }], published],
    ["a play was deleted", true, [mesh], published],
    ["a play was replaced by another", true, [mesh, { id: "flood", version: 1 }], published],
  ] as const)("when %s, answers %s", (_case, expected, plays, snapshotItems) => {
    expect(hasUnpublishedChanges(plays, snapshotItems)).toBe(expected);
  });
});
