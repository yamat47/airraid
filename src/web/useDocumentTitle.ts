import { useEffect } from "react";

const SITE = "AirRaid";

/** The title of a page: what the page is, then the site. Null is the site alone. */
export function documentTitle(title: string | null): string {
  return title === null ? SITE : `${title} - ${SITE}`;
}

/**
 * Names the page in the browser's tab, its history, and the file a print to PDF is saved as:
 * what the page is, then the site. Null is a page with nothing to name yet, which is the site
 * alone.
 *
 * The component that is the screen calls it, not one that decides which screen to render: the
 * title is whatever the last effect wrote, and a parent's effect does not run again when the
 * screen under it changes.
 */
export function useDocumentTitle(title: string | null): void {
  useEffect(() => {
    document.title = documentTitle(title);
  }, [title]);
}
