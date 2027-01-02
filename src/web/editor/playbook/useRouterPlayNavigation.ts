import { useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import type { PlayNavigation } from "../../published/types";

/** The play an address has open: the id in its hash, whichever way the play is open. */
export function readPlayId(hash: string): string | null {
  const encoded = hash.slice(1);
  if (encoded === "") return null;
  // A hash that is not valid percent-encoding is nobody's play id: the page shows the overview.
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

export function hashOf(playId: string): string {
  return `#${encodeURIComponent(playId)}`;
}

// The editor entry's side of PlayNavigation, for the page of a suspended playbook: the open play
// lives in the hash of /playbooks/<id>, as it does on
// the view page, and the moves go through the router, which owns the history here.
export function useRouterPlayNavigation(): PlayNavigation {
  const location = useLocation();
  const navigate = useNavigate();
  // Where the overview was when a play was opened from it. The page stays mounted while a play is
  // open, so a ref holds it until the overview is back.
  const overviewScrollYRef = useRef(0);
  const wasOpenedFromOverview =
    (location.state as { openedFromOverview?: boolean } | null)?.openedFromOverview === true;

  return {
    openPlayId: readPlayId(location.hash),
    hrefOf: hashOf,
    open: (playId) => {
      overviewScrollYRef.current = window.scrollY;
      void navigate({ hash: hashOf(playId) }, { state: { openedFromOverview: true } });
    },
    move: (playId) => {
      void navigate({ hash: hashOf(playId) }, { replace: true, state: location.state });
    },
    // Back to the overview's own entry when the play was opened from it; a play opened by its
    // address has no such entry, and the overview takes its place.
    close: () => {
      if (wasOpenedFromOverview) void navigate(-1);
      else void navigate({ hash: "" }, { replace: true });
    },
    overviewScrollY: () => overviewScrollYRef.current,
  };
}
