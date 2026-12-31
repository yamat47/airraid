import type { PlayNavigation } from "./types";

/** The navigation of a print layout, which has no play to open and nowhere to move to. */
export const NO_NAVIGATION: PlayNavigation = {
  openPlayId: null,
  hrefOf: () => "",
  open: () => {},
  move: () => {},
  close: () => {},
  overviewScrollY: () => 0,
};
