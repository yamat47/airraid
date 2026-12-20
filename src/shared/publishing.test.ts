import { describe, expect, it } from "vitest";
import { hasUnpublishedChanges, publishablePlays } from "./publishing";

const trips = { name: "Trips", color: "blue" } as const;
const mesh = { id: "mesh", version: 2, tags: [trips] };
const smash = { id: "smash", version: 1, tags: [] };
const published = [
  { playId: "mesh", version: 2, tags: [trips] },
  { playId: "smash", version: 1, tags: [] },
];

describe("hasUnpublishedChanges", () => {
  // The expected answer is the second column, where the title's second %s reads it.
  it.each([
    ["nothing was published", true, [mesh, smash], null],
    ["the plays are the ones published, in the same order", false, [mesh, smash], published],
    ["no play exists and the snapshot is empty", false, [], []],
    ["a play was saved since", true, [{ ...mesh, version: 3 }, smash], published],
    ["the plays were reordered", true, [smash, mesh], published],
    ["a play was added", true, [mesh, smash, { id: "flood", version: 1, tags: [] }], published],
    ["a play was deleted", true, [mesh], published],
    [
      "a play was replaced by another",
      true,
      [mesh, { id: "flood", version: 1, tags: [] }],
      published,
    ],
    ["a play was given a tag", true, [mesh, { ...smash, tags: [trips] }], published],
    ["a tag was taken off a play", true, [{ ...mesh, tags: [] }, smash], published],
    [
      "a tag was renamed",
      true,
      [{ ...mesh, tags: [{ ...trips, name: "Trips Rt" }] }, smash],
      published,
    ],
    [
      "a tag changed its color",
      true,
      [{ ...mesh, tags: [{ ...trips, color: "red" }] }, smash],
      published,
    ],
  ] as const)("when %s, answers %s", (_case, expected, plays, snapshotItems) => {
    expect(hasUnpublishedChanges(plays, snapshotItems)).toBe(expected);
  });
});

describe("publishablePlays", () => {
  it("leaves the hidden plays out and gives each play its tags in the playbook's order", () => {
    const draft = {
      plays: [
        { id: "mesh", version: 2, hidden: false },
        { id: "wrinkle", version: 1, hidden: true },
        { id: "smash", version: 1, hidden: false },
      ],
      tags: [
        { id: "tag-trips", name: "Trips", color: "blue" },
        { id: "tag-third", name: "3rd down", color: "red" },
      ],
      playTagIds: { mesh: ["tag-third", "tag-trips"], wrinkle: ["tag-trips"] },
    } as const;

    const plays = publishablePlays(draft);

    expect(plays).toEqual([
      {
        id: "mesh",
        version: 2,
        tags: [
          { name: "Trips", color: "blue" },
          { name: "3rd down", color: "red" },
        ],
      },
      { id: "smash", version: 1, tags: [] },
    ]);
  });
});
