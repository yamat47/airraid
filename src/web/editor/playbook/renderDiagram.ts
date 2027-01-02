import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import type { StoredPlayData } from "../../../shared/api";

// The width of the images of a diagram ("Publishing" in docs/design.md): large enough for a phone
// held sideways and for print, and what the library renders by default.
const IMAGE_WIDTH = 1600;

// The pictures drawn in this page, by the diagram they are of. A diagram is a value that an edit
// replaces and never changes, so the object stands for what it draws, and a picture goes when
// nothing holds its diagram any more.
const drawn = new WeakMap<object, Promise<Blob>>();

/**
 * A diagram as the picture a reader gets. A publish draws the published images with this and
 * View draws the open play with it, so what View shows is what a publish would send.
 */
export function renderDiagram(data: StoredPlayData): Promise<Blob> {
  const render = () =>
    renderPlayToPng(migratePlayData(data), {
      width: IMAGE_WIDTH,
      // The app sets no --playmaker-* variables, so the defaults on the document root are
      // the colors the editor draws with.
      themeFrom: document.documentElement,
    });
  if (typeof data !== "object" || data === null) return render();
  const held = drawn.get(data);
  if (held !== undefined) return held;
  const picture = render();
  drawn.set(data, picture);
  // A failure is not kept: the next one to ask draws again.
  picture.catch(() => drawn.delete(data));
  return picture;
}
