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
  /**
   * "tabs" in the header, where no play is open and the two are places of the playbook.
   * "segmented" on the bar of an open play, where they are two ways of having that play open.
   */
  readonly shape: "tabs" | "segmented";
};

// The two ways a user has a playbook open: View, which is the published version as the viewers
// see it, and Edit, which is the draft. The same control sits in the header of both, and it keeps
// what is open: the play is chosen first, and how it is opened second.
export function ModeSwitch({
  playbookId,
  mode,
  canView,
  openPlayId,
  notInView,
  shape,
}: ModeSwitchProps) {
  const place = usePlaybookPlace();
  const hash = openPlayId === null ? "" : hashOf(openPlayId);
  const item = shape === "tabs" ? "tab" : "segment";

  return (
    <nav className={shape} aria-label="Mode">
      {canView ? (
        <Link
          to={{ pathname: place.viewPath(playbookId), hash: notInView === undefined ? hash : "" }}
          state={notInView === undefined ? undefined : { [PLAY_NOT_IN_VIEW]: notInView }}
          className={item}
          aria-current={mode === "view" ? "page" : undefined}
        >
          View
        </Link>
      ) : (
        <span
          className={`${item} ${item}-off`}
          title="Nothing is published yet, so there's nothing to view"
        >
          View
        </span>
      )}
      <Link
        to={{ pathname: place.editPath(playbookId), hash }}
        className={item}
        aria-current={mode === "edit" ? "page" : undefined}
      >
        Edit
      </Link>
    </nav>
  );
}
