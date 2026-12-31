import type { PublishedItem } from "../../shared/api";

/** A published play with the number it has in the playbook, which a filter does not change. */
export type NumberedItem = {
  readonly item: PublishedItem;
  readonly number: number;
};

/**
 * Where the published version's images and pages are. The players' page reads them under its view
 * link, the editor's View under the playbook, behind the session, and the sample out of the page's
 * own memory.
 */
export type PublishedLinks = {
  readonly imageUrl: (item: PublishedItem) => string;
  /** The overview, which is the way back from the print layout. */
  readonly overviewHref: string;
  /**
   * Goes to an address of the page's own without loading the document again, for a page that
   * would lose what it holds by a load. Left out, a link is the browser's to follow.
   */
  readonly follow?: (href: string) => void;
};

/**
 * Which play is open and how the page moves between the overview and the plays. Opening from the
 * overview adds a history entry; moving to the previous or next play replaces it, so back from any
 * play returns to the overview rather than retracing every swipe.
 */
export type PlayNavigation = {
  /** The open play, or null on the overview. */
  readonly openPlayId: string | null;
  /** The address of a play, for the link around its thumbnail. */
  readonly hrefOf: (playId: string) => string;
  readonly open: (playId: string) => void;
  readonly move: (playId: string) => void;
  readonly close: () => void;
  /** How far the overview was scrolled when a play was last opened from it. */
  readonly overviewScrollY: () => number;
};
