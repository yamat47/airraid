import { Link } from "react-router";
import { usePlaybookPlace } from "./place";
import { hashOf } from "./useRouterPlayNavigation";

/** Why View has not got the play that is open in Edit, which View says when the tab leads there. */
export type PlayNotInView = {
  readonly title: string;
  readonly reason: "hidden" | "unpublished";
};

/** The name under which the View tab leaves a `PlayNotInView` in the navigation's state. */
export const PLAY_NOT_IN_VIEW = "playNotInView";

type ModeSwitchProps = {
  readonly playbookId: string;
  readonly mode: "view" | "edit";
  /** Whether anything is published. Until then there is nothing for View to show. */
  readonly canView: boolean;
  /** The play that is open on this page, which the other tab opens too. Null when none is. */
  readonly openPlayId: string | null;
  /** In Edit, set when the open play is not in the published version: View then opens its overview. */
  readonly notInView?: PlayNotInView | undefined;
};

// The two ways a user has a playbook open: View, which is the published version as the viewers
// see it, and Edit, which is the draft. The same control sits in the header of both, and it keeps
// what is open: the play is chosen first, and how it is opened second.
export function ModeSwitch({ playbookId, mode, canView, openPlayId, notInView }: ModeSwitchProps) {
  const place = usePlaybookPlace();
  const hash = openPlayId === null ? "" : hashOf(openPlayId);

  return (
    <nav className="tabs" aria-label="Mode">
      {canView ? (
        <Link
          to={{ pathname: place.viewPath(playbookId), hash: notInView === undefined ? hash : "" }}
          state={notInView === undefined ? undefined : { [PLAY_NOT_IN_VIEW]: notInView }}
          className="tab"
          aria-current={mode === "view" ? "page" : undefined}
        >
          View
        </Link>
      ) : (
        <span className="tab tab-off" title="Nothing is published yet, so there's nothing to view">
          View
        </span>
      )}
      <Link
        to={{ pathname: place.editPath(playbookId), hash }}
        className="tab"
        aria-current={mode === "edit" ? "page" : undefined}
      >
        Edit
      </Link>
    </nav>
  );
}
