import type { PlayDataInput, Player } from "@yamat47/playmaker";

// The templates a new playbook starts with: an offensive formation against a defensive front, the
// thing a coach draws before every play. They are the playbook's own from then on, to change or
// delete. The titles read as a coach writes them: the personnel (backs, then tight ends), the
// formation and its strength, and the front.

type Spot = readonly [label: string, lateralYard: number, downfieldYard: number];

const LINE: readonly Spot[] = [
  ["LT", 21.5, -1],
  ["LG", 24, -1],
  ["C", 26.5, -1],
  ["RG", 29, -1],
  ["RT", 31.5, -1],
];

function players(
  prefix: string,
  shape: Player["shape"],
  spots: readonly Spot[],
): readonly Player[] {
  return spots.map(([label, lateralYard, downfieldYard], index) => ({
    id: `${prefix}${index}`,
    label,
    shape,
    position: { lateralYard, downfieldYard },
  }));
}

function diagram(
  linemen: readonly Spot[],
  skill: readonly Spot[],
  defense: readonly Spot[],
): PlayDataInput {
  return {
    version: 2,
    field: { zone: "middle" },
    players: [
      ...players("ol", "square", linemen),
      ...players("o", "circle", skill),
      ...players("d", "circle", defense),
    ],
    lines: [],
  };
}

export const STARTER_TEMPLATES: readonly {
  readonly title: string;
  readonly data: PlayDataInput;
}[] = [
  {
    title: "21 I Pro Rt vs. 4-3 Over",
    data: diagram(
      [...LINE, ["Y", 34.5, -1]],
      [
        ["QB", 26.5, -3],
        ["FB", 26.5, -6],
        ["TB", 26.5, -8.5],
        ["X", 6.5, -1],
        ["Z", 46.5, -2],
      ],
      [
        ["E", 20.5, 1.5],
        ["N", 25.5, 1.5],
        ["T", 30, 1.5],
        ["E", 35.5, 1.5],
        ["W", 22.5, 5],
        ["M", 27, 5],
        ["S", 34.5, 5],
        ["CB", 6.5, 6],
        ["CB", 46.5, 6],
        ["FS", 23, 11],
        ["SS", 32, 9],
      ],
    ),
  },
  {
    title: "10 Gun Trips Rt vs. 3-4 Odd",
    data: diagram(
      LINE,
      [
        ["QB", 26.5, -5],
        ["RB", 24, -5],
        ["X", 5.5, -1],
        ["Y", 36, -2],
        ["H", 42, -2],
        ["Z", 47.5, -1],
      ],
      [
        ["E", 20.5, 1.5],
        ["N", 26.5, 1.5],
        ["E", 32.5, 1.5],
        ["W", 17.5, 2.5],
        ["M", 24.5, 5],
        ["T", 29, 5],
        ["S", 36, 4.5],
        ["CB", 6, 6],
        ["CB", 47.5, 6],
        ["SS", 41.5, 8.5],
        ["FS", 24, 12],
      ],
    ),
  },
];
