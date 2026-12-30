import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useEffect, useState } from "react";
import type { Play } from "../../../shared/api";

// Wide enough for the one-play screen on a laptop. The published images are twice as wide, for
// print, which the draft is not for.
const IMAGE_WIDTH = 800;

/**
 * The diagrams of the plays as images, by play id: object URLs the browser renders one after the
 * other, so the first plays are there before the last. A play is missing until its image is.
 */
export function useDraftImages(plays: readonly Play[]): Readonly<Record<string, string>> {
  const [urls, setUrls] = useState<Readonly<Record<string, string>>>({});

  useEffect(() => {
    let isCurrent = true;
    const made: string[] = [];
    const render = async () => {
      for (const play of plays) {
        const png = await renderPlayToPng(migratePlayData(play.data), {
          width: IMAGE_WIDTH,
          themeFrom: document.documentElement,
        });
        if (!isCurrent) return;
        const url = URL.createObjectURL(png);
        made.push(url);
        setUrls((current) => ({ ...current, [play.id]: url }));
      }
    };
    // A play that cannot be drawn stays without its image, and the ones after it with it.
    render().catch(() => {});
    return () => {
      isCurrent = false;
      for (const url of made) URL.revokeObjectURL(url);
    };
  }, [plays]);

  return urls;
}
