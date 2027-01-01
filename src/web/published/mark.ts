// "Made with", AirRaid's mark, and its name, as a canvas draws them: on a diagram saved as a file
// (exportPng.ts) and on the card of a play link (playCard.ts). The mark's shape is that of
// public/favicon.svg, repeated here since a canvas cannot draw a stylesheet's background.

const MARK_SIZE = 32;
const MARK_CORNER = 7;
const MARK_STROKE = "M9 23 16 9l7 14M12.2 18h7.6";
const MARK_STROKE_WIDTH = 2.75;

const LEAD = "Made with";
const NAME = "AirRaid";

export type Credit = {
  readonly family: string;
  /** The size of the name. The words before it and the mark follow from it. */
  readonly size: number;
  readonly leadColor: string;
  readonly nameColor: string;
  readonly markColor: string;
  readonly markStrokeColor: string;
};

type Layout = {
  readonly leadFont: string;
  readonly nameFont: string;
  readonly markSide: number;
  readonly gap: number;
};

function layoutOf({ family, size }: Credit): Layout {
  return {
    leadFont: `500 ${size * 0.82}px ${family}`,
    nameFont: `600 ${size}px ${family}`,
    markSide: size * 1.18,
    gap: size * 0.35,
  };
}

/** The height the credit takes, which is the mark's. */
export function creditHeight(credit: Credit): number {
  return layoutOf(credit).markSide;
}

/**
 * The width the credit takes. It waits for the typeface first: one is fetched when a text on the
 * page first needs it, and the canvas measures and draws in the next one of the list until then.
 */
export async function measureCredit(
  context: CanvasRenderingContext2D,
  credit: Credit,
): Promise<number> {
  const { leadFont, nameFont, markSide, gap } = layoutOf(credit);
  await Promise.all([
    document.fonts.load(leadFont, LEAD),
    document.fonts.load(nameFont, NAME),
  ]).catch(() => {});
  context.font = leadFont;
  const leadWidth = context.measureText(LEAD).width;
  context.font = nameFont;
  return leadWidth + gap + markSide + gap + context.measureText(NAME).width;
}

/** Draws the credit from `x` on, around the line `middle`. Measure it first. */
export function drawCredit(
  context: CanvasRenderingContext2D,
  credit: Credit,
  x: number,
  middle: number,
) {
  const { leadFont, nameFont, markSide, gap } = layoutOf(credit);
  // The middle of the em box sits above the middle of the letters.
  const textY = middle + credit.size * 0.06;
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.font = leadFont;
  context.fillStyle = credit.leadColor;
  context.fillText(LEAD, x, textY);
  const markX = x + context.measureText(LEAD).width + gap;

  context.save();
  context.translate(markX, middle - markSide / 2);
  context.scale(markSide / MARK_SIZE, markSide / MARK_SIZE);
  context.fillStyle = credit.markColor;
  context.beginPath();
  context.roundRect(0, 0, MARK_SIZE, MARK_SIZE, MARK_CORNER);
  context.fill();
  context.strokeStyle = credit.markStrokeColor;
  context.lineWidth = MARK_STROKE_WIDTH;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.stroke(new Path2D(MARK_STROKE));
  context.restore();

  context.font = nameFont;
  context.fillStyle = credit.nameColor;
  context.fillText(NAME, markX + markSide + gap, textY);
}
