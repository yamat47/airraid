// The image of a play as a file of the user's own: the published diagram with the service's mark
// in its corner, so a picture that is passed on says where it was drawn.

import { type Credit, creditHeight, drawCredit, measureCredit } from "./mark";

/** The width the proportions of the mark are written for, which is the published image's. */
const REFERENCE_WIDTH = 1600;

function tokenOf(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim();
}

// "Made with", the mark, and the name on a plate in the lower right corner. The mark and the name
// alone read as a label of the picture to someone who does not know the service; the words say
// that it is the tool the play was drawn in. The plate is nearly opaque, since a yard line or a
// route that ran through the words would make both hard to read.
async function drawMark(context: CanvasRenderingContext2D, width: number, height: number) {
  const style = getComputedStyle(document.documentElement);
  const unit = width / REFERENCE_WIDTH;
  const padX = 16 * unit;
  const padY = 12 * unit;
  const margin = 20 * unit;
  const credit: Credit = {
    family: tokenOf(style, "--font-sans"),
    size: 34 * unit,
    leadColor: tokenOf(style, "--color-text-muted"),
    nameColor: tokenOf(style, "--color-text"),
    markColor: tokenOf(style, "--color-accent"),
    markStrokeColor: tokenOf(style, "--color-on-accent"),
  };

  const plateWidth = (await measureCredit(context, credit)) + 2 * padX;
  const plateHeight = creditHeight(credit) + 2 * padY;
  const plateX = width - margin - plateWidth;
  const plateY = height - margin - plateHeight;

  context.globalAlpha = 0.92;
  context.fillStyle = tokenOf(style, "--color-surface");
  context.beginPath();
  context.roundRect(plateX, plateY, plateWidth, plateHeight, 12 * unit);
  context.fill();
  context.globalAlpha = 1;

  drawCredit(context, credit, plateX + padX, plateY + plateHeight / 2);
}

async function markDiagram(diagram: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(diagram);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("The browser gave no 2d context for the export");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  await drawMark(context, canvas.width, canvas.height);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error("The browser could not encode the export as PNG"));
      else resolve(blob);
    }, "image/png");
  });
}

function save(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The download has the blob once the click is handled, and the address is of no more use.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// What a file system refuses in a name, or reads as a path.
const UNSAFE_IN_FILE_NAME = /[\\/:*?"<>|\p{Cc}]/gu;

/**
 * The name of a play's file: the playbook, then the play by its number and its title. A play that
 * is hidden from the viewers has no number, and its file goes by the two titles.
 */
export function playFileName(
  playbookTitle: string,
  number: number | null,
  playTitle: string,
): string {
  const numbered = number === null ? "" : ` ${String(number).padStart(2, "0")}`;
  const name = `${playbookTitle}${numbered} ${playTitle}`;
  return `${name.replace(UNSAFE_IN_FILE_NAME, "-").replace(/\s+/g, " ").trim()}.png`;
}

/** Saves the diagram at `imageUrl` as a PNG file with AirRaid's mark in its corner. */
export async function exportDiagramAsPng(imageUrl: string, fileName: string): Promise<void> {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error(`The diagram answered ${response.status}`);
  save(await markDiagram(await response.blob()), fileName);
}
