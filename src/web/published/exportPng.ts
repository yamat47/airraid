// The image of a play as a file of the user's own: the published diagram with the service's mark
// in its corner, so a picture that is passed on says where it was drawn.

/** The width the proportions of the mark are written for, which is the published image's. */
const REFERENCE_WIDTH = 1600;

// The mark of the header and the favicon (public/favicon.svg), on its 32 by 32 square.
const MARK_SIZE = 32;
const MARK_CORNER = 7;
const MARK_STROKE = "M9 23 16 9l7 14M12.2 18h7.6";
const MARK_STROKE_WIDTH = 2.75;

const LEAD = "Made with";
const NAME = "AirRaid";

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
  const markSide = 40 * unit;
  const gap = 12 * unit;
  const padX = 16 * unit;
  const padY = 12 * unit;
  const margin = 20 * unit;

  const family = tokenOf(style, "--font-sans");
  const leadFont = `500 ${28 * unit}px ${family}`;
  const nameFont = `600 ${34 * unit}px ${family}`;
  // A typeface is fetched when a text on the page first needs it, and the canvas draws in the
  // next one of the list until then.
  await Promise.all([
    document.fonts.load(leadFont, LEAD),
    document.fonts.load(nameFont, NAME),
  ]).catch(() => {});
  context.font = leadFont;
  const leadWidth = context.measureText(LEAD).width;
  context.font = nameFont;
  const nameWidth = context.measureText(NAME).width;

  const plateWidth = padX + leadWidth + gap + markSide + gap + nameWidth + padX;
  const plateHeight = markSide + 2 * padY;
  const plateX = width - margin - plateWidth;
  const plateY = height - margin - plateHeight;
  // The middle of the em box sits above the middle of the letters.
  const textY = plateY + plateHeight / 2 + 2 * unit;
  const markX = plateX + padX + leadWidth + gap;

  context.globalAlpha = 0.92;
  context.fillStyle = tokenOf(style, "--color-surface");
  context.beginPath();
  context.roundRect(plateX, plateY, plateWidth, plateHeight, 12 * unit);
  context.fill();
  context.globalAlpha = 1;

  context.textBaseline = "middle";
  context.font = leadFont;
  context.fillStyle = tokenOf(style, "--color-text-muted");
  context.fillText(LEAD, plateX + padX, textY);

  context.save();
  context.translate(markX, plateY + padY);
  context.scale(markSide / MARK_SIZE, markSide / MARK_SIZE);
  context.fillStyle = tokenOf(style, "--color-accent");
  context.beginPath();
  context.roundRect(0, 0, MARK_SIZE, MARK_SIZE, MARK_CORNER);
  context.fill();
  context.strokeStyle = tokenOf(style, "--color-on-accent");
  context.lineWidth = MARK_STROKE_WIDTH;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.stroke(new Path2D(MARK_STROKE));
  context.restore();

  context.font = nameFont;
  context.fillStyle = tokenOf(style, "--color-text");
  context.fillText(NAME, markX + markSide + gap, textY);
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

/** The name of a play's file: the playbook, then the play by its number and its title. */
export function playFileName(playbookTitle: string, number: number, playTitle: string): string {
  const name = `${playbookTitle} ${String(number).padStart(2, "0")} ${playTitle}`;
  return `${name.replace(UNSAFE_IN_FILE_NAME, "-").replace(/\s+/g, " ").trim()}.png`;
}

/** Saves the diagram at `imageUrl` as a PNG file with AirRaid's mark in its corner. */
export async function exportDiagramAsPng(imageUrl: string, fileName: string): Promise<void> {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error(`The diagram answered ${response.status}`);
  save(await markDiagram(await response.blob()), fileName);
}
