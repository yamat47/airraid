import { captureException } from "@sentry/browser";
import { useEffect, useState } from "react";
import type { StoredPlayData } from "../../../shared/api";
import { renderDiagram } from "./renderDiagram";

type Held = {
  readonly data: StoredPlayData;
  /** Null for a diagram that could not be drawn. */
  readonly url: string | null;
};

export type DiagramImage =
  | { readonly status: "drawing" }
  | { readonly status: "drawn"; readonly url: string }
  | { readonly status: "failed" };

/** The address of the picture of a diagram as it stands, for as long as the page shows it. */
export function useDiagramImage(data: StoredPlayData): DiagramImage {
  const [held, setHeld] = useState<Held | null>(null);

  useEffect(() => {
    let isCurrent = true;
    let objectUrl: string | null = null;
    renderDiagram(data).then(
      (picture) => {
        if (!isCurrent) return;
        objectUrl = URL.createObjectURL(picture);
        setHeld({ data, url: objectUrl });
      },
      (error: unknown) => {
        // The user is told, but a play that cannot be drawn is a bug, and the Worker never hears
        // of it.
        captureException(error);
        if (isCurrent) setHeld({ data, url: null });
      },
    );
    return () => {
      isCurrent = false;
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
  }, [data]);

  // What is held is of another diagram until the one asked for is drawn.
  if (held === null || held.data !== data) return { status: "drawing" };
  return held.url === null ? { status: "failed" } : { status: "drawn", url: held.url };
}
