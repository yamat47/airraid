import type { Line, LineKind, PlayDataInput, Player } from "@yamat47/playmaker";

// The diagrams Airraid ships (the templates of a new playbook, the plays of the sample playbook)
// are written here as a coach reads them: who lines up where, and who goes where. A line names
// the player it starts from by his label, and the type of `lines` takes only the labels of that
// diagram's offense, so a line from a player who is not there does not compile.

/**
 * Yards from the left sideline, then yards from the line of scrimmage (the backfield is negative),
 * both in half yards: the library holds no position off its grid and would round another.
 */
type Point = readonly [lateralYard: number, downfieldYard: number];

// The colors a coach can give a player or a line in the editor: the library's swatches (the
// fallbacks of `--playmaker-swatch-2` to `-4`, which it does not export), which Airraid leaves as
// they are. A shipped diagram uses no other, so every color in it is one the
// coach can pick again after changing it.
export const RED = "#d32f2f";
export const BLUE = "#1976d2";
export const GREEN = "#388e3c";
type Swatch = typeof RED | typeof BLUE | typeof GREEN;

/** An offensive player: where he lines up, and "square" for a lineman or a tight end on the line. */
type OffenseSpot = readonly [lateralYard: number, downfieldYard: number, shape?: "square"];
/** The offense by label. A label is taken once, so a line can name its player by it. */
type Offense = Readonly<Record<string, OffenseSpot>>;

/**
 * A defender: his label, where he lines up, and a color when he is the one the offense reads. A
 * read defender is filled, so he stands out among the ten who are not.
 */
type Defender = readonly [label: string, lateralYard: number, downfieldYard: number, read?: Swatch];

type LineSpec<Label extends string> = {
  readonly kind: LineKind;
  readonly from: Label;
  readonly via?: readonly Point[];
  readonly to: Point;
  /** A smooth curve through the points instead of straight segments. */
  readonly curve?: true;
  readonly color?: Swatch;
};

/** The five linemen, on the ball. Every shipped diagram has them here. */
export const LINE = {
  LT: [21.5, -1, "square"],
  LG: [24, -1, "square"],
  C: [26.5, -1, "square"],
  RG: [29, -1, "square"],
  RT: [31.5, -1, "square"],
} as const satisfies Offense;

function position([lateralYard, downfieldYard]: Point): Player["position"] {
  return { lateralYard, downfieldYard };
}

export function diagram<const O extends Offense>(
  offense: O,
  defense: readonly Defender[],
  lines: readonly LineSpec<keyof O & string>[] = [],
): PlayDataInput {
  const offensePlayers = Object.entries(offense).map(
    ([label, [lateralYard, downfieldYard, shape]]): Player => ({
      id: `o-${label}`,
      label,
      shape: shape ?? "circle",
      position: { lateralYard, downfieldYard },
    }),
  );
  const defensePlayers = defense.map(
    ([label, lateralYard, downfieldYard, read], index): Player => ({
      id: `d-${index}`,
      label,
      shape: "circle",
      position: { lateralYard, downfieldYard },
      ...(read === undefined ? {} : { color: read, fill: "solid" }),
    }),
  );
  return {
    version: 2,
    field: { zone: "middle" },
    players: [...offensePlayers, ...defensePlayers],
    lines: lines.map(
      ({ kind, from, via = [], to, curve, color }, index): Line => ({
        id: `l-${index}`,
        kind,
        startPlayerId: `o-${from}`,
        waypoints: via.map(position),
        end: position(to),
        interpolation: curve === true ? "bezier" : "straight",
        ...(color === undefined ? {} : { color }),
      }),
    ),
  };
}
