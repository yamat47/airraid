import { useId } from "react";

// Yards to pixels: the library's default field window is 53 yards across and 30 deep.
const YARD = 10;
const WIDTH = 53 * YARD;
const HEIGHT = 30 * YARD;
const LOS_Y = 17 * YARD;
const YARD_LINES = [2, 7, 12, 22, 27].map((yards) => yards * YARD);
const HASH_XS = [20 * YARD, 33 * YARD];
const HASH_YS = Array.from({ length: HEIGHT / YARD - 1 }, (_, i) => (i + 1) * YARD).filter(
  (y) => !YARD_LINES.includes(y) && y !== LOS_Y,
);
const PLAYER_RADIUS = 9;

// Chalk on the field green, in the vocabulary of the editor: circles for the offense, a square for
// the center, routes with an arrowhead, and the short bar of a pass block. The play is a smash
// concept, the name the Playwright flow gives its second play: the Z runs a corner, the slot a hitch.
export function LandingDiagram() {
  const arrowId = useId();
  const arrow = `url(#${arrowId})`;

  return (
    <svg
      className="home-diagram"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="A pass play drawn in chalk: the Z runs a corner, the slot a hitch, the X a slant, and the back swings to the flat"
    >
      <defs>
        <marker
          id={arrowId}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="4"
          markerHeight="4"
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10z" fill="currentColor" />
        </marker>
      </defs>

      <g stroke="currentColor" opacity="0.3" strokeWidth="1">
        {YARD_LINES.map((y) => (
          <line key={y} x1="0" x2={WIDTH} y1={y} y2={y} />
        ))}
        {HASH_XS.map((x) =>
          HASH_YS.map((y) => <line key={`${x}-${y}`} x1={x - 4} x2={x + 4} y1={y} y2={y} />),
        )}
      </g>
      <line x1="0" x2={WIDTH} y1={LOS_Y} y2={LOS_Y} stroke="currentColor" strokeWidth="2" />

      <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        {/* Pass protection: each lineman steps up and sets. */}
        {[217, 241, 289, 313].map((x) => (
          <path key={x} d={`M${x} 172V160M${x - 7} 160H${x + 7}`} />
        ))}
        <path d="M265 172V160M258 160H272" />
        {/* X: slant */}
        <path d="M75 172V140L150 92" markerEnd={arrow} />
        {/* H: dig */}
        <path d="M155 180V86H262" markerEnd={arrow} />
        {/* Y: hitch */}
        <path d="M375 180V112L360 131" markerEnd={arrow} />
        {/* Z: corner */}
        <path d="M455 172V60L515 18" markerEnd={arrow} />
        {/* Back: swing */}
        <path d="M229 203C205 198 180 190 135 176" markerEnd={arrow} />
      </g>

      <g fill="none" stroke="currentColor" strokeWidth="2.5">
        <rect x={265 - PLAYER_RADIUS} y={181 - PLAYER_RADIUS} width="18" height="18" />
        {[
          [217, 181],
          [241, 181],
          [289, 181],
          [313, 181],
          [75, 181],
          [455, 181],
          [155, 189],
          [375, 189],
          [265, 212],
          [229, 212],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={PLAYER_RADIUS} />
        ))}
      </g>
    </svg>
  );
}
