// The card of a play link ("Play links" in docs/design.md): the picture a chat or a timeline draws
// for the link. A band of ink with the play's title and the service's name, over the published
// diagram cut to the yards the play uses.

import { PLAY_CARD_HEIGHT, PLAY_CARD_WIDTH } from "../../shared/api";
import { type Credit, drawCredit, measureCredit } from "./mark";

// The band over the diagram. The title stands at its left and the credit at its right: a
// timeline lays its own line over the lower left corner of the picture.
const BAND_HEIGHT = 88;
const BAND_PADDING = 40;
// White on ink reads heavier than ink on white, so the title is in the medium weight and not in
// the one a heading has on a page.
const TITLE_WEIGHT = 500;
// The title is set in the largest of these it fits in, and cut short in the smallest.
const TITLE_SIZES = [30, 27, 24];
const CREDIT_SIZE = 24;

function tokenOf(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim();
}

type Rows = { readonly top: number; readonly bottom: number };

// The rows of the diagram the play is drawn in. The field is drawn in grays and the play in black
// and in colors, so a pixel that is dark or has a hue belongs to the play.
function findPlayRows(bitmap: ImageBitmap): Rows | null {
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) return null;
  context.drawImage(bitmap, 0, 0);
  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);

  const isPlay = (row: number): boolean => {
    let hits = 0;
    for (let column = 0; column < bitmap.width; column += 2) {
      const offset = (row * bitmap.width + column) * 4;
      const red = data[offset] ?? 255;
      const green = data[offset + 1] ?? 255;
      const blue = data[offset + 2] ?? 255;
      const brightest = Math.max(red, green, blue);
      const isDark = brightest < 96;
      const hasHue = brightest - Math.min(red, green, blue) > 64;
      // A few pixels are the soft edge of a gray line, not a player.
      if ((isDark || hasHue) && ++hits >= 4) return true;
    }
    return false;
  };

  let top = 0;
  while (top < bitmap.height && !isPlay(top)) top += 1;
  if (top === bitmap.height) return null;
  let bottom = bitmap.height - 1;
  while (bottom > top && !isPlay(bottom)) bottom -= 1;
  return { top, bottom };
}

type Frame = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

// Draws the diagram into the frame and cuts the yards above and under the play that the frame has
// no room for. The field keeps its whole width. A play that is deeper than the frame is shown from
// its first row to its last, narrower, on the white the diagram's own margin is drawn in.
function drawDiagram(
  context: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  frame: Frame,
  surface: string,
) {
  context.fillStyle = surface;
  context.fillRect(frame.x, frame.y, frame.width, frame.height);

  const rows = findPlayRows(bitmap);
  // A yard of room around the play.
  const room = bitmap.width / 53;
  const playTop = rows === null ? 0 : Math.max(0, rows.top - room);
  const playBottom = rows === null ? bitmap.height : Math.min(bitmap.height, rows.bottom + room);

  const rowsOfFrame = (bitmap.width * frame.height) / frame.width;
  const shown = Math.min(bitmap.height, Math.max(rowsOfFrame, playBottom - playTop));
  const middle = (playTop + playBottom) / 2;
  const top = Math.min(Math.max(0, middle - shown / 2), bitmap.height - shown);
  const width = (bitmap.width * frame.height) / shown;
  context.drawImage(
    bitmap,
    0,
    top,
    bitmap.width,
    shown,
    frame.x + (frame.width - width) / 2,
    frame.y,
    width,
    frame.height,
  );
}

function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && context.measureText(`${cut.trimEnd()}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
}

async function drawTitle(
  context: CanvasRenderingContext2D,
  title: string,
  family: string,
  maxWidth: number,
) {
  const fonts = TITLE_SIZES.map((size) => `${TITLE_WEIGHT} ${size}px ${family}`);
  await Promise.all(fonts.map((font) => document.fonts.load(font, title))).catch(() => {});
  for (const font of fonts) {
    context.font = font;
    if (context.measureText(title).width <= maxWidth) break;
  }
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.fillText(fitText(context, title, maxWidth), BAND_PADDING, BAND_HEIGHT / 2 + 2);
}

/** The card of a play as a PNG, drawn from its published diagram and its title. */
export async function drawPlayCard(diagram: Blob, title: string): Promise<Blob> {
  const bitmap = await createImageBitmap(diagram);
  const canvas = document.createElement("canvas");
  canvas.width = PLAY_CARD_WIDTH;
  canvas.height = PLAY_CARD_HEIGHT;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("The browser gave no 2d context for the card");
  context.imageSmoothingQuality = "high";

  const tokens = getComputedStyle(document.documentElement);
  const family = tokenOf(tokens, "--font-sans");
  drawDiagram(
    context,
    bitmap,
    { x: 0, y: BAND_HEIGHT, width: PLAY_CARD_WIDTH, height: PLAY_CARD_HEIGHT - BAND_HEIGHT },
    tokenOf(tokens, "--color-surface"),
  );
  bitmap.close();
  context.fillStyle = tokenOf(tokens, "--color-text");
  context.fillRect(0, 0, PLAY_CARD_WIDTH, BAND_HEIGHT);

  const credit: Credit = {
    family,
    size: CREDIT_SIZE,
    leadColor: "rgb(255 255 255 / 0.62)",
    nameColor: "#ffffff",
    markColor: tokenOf(tokens, "--color-accent"),
    markStrokeColor: tokenOf(tokens, "--color-on-accent"),
  };
  const creditWidth = await measureCredit(context, credit);
  drawCredit(context, credit, PLAY_CARD_WIDTH - BAND_PADDING - creditWidth, BAND_HEIGHT / 2);

  context.fillStyle = "#ffffff";
  await drawTitle(context, title, family, PLAY_CARD_WIDTH - 2 * BAND_PADDING - creditWidth - 48);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error("The browser could not encode the card as PNG"));
      else resolve(blob);
    }, "image/png");
  });
}
