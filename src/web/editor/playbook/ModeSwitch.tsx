import { Link } from "react-router";
import { usePlaybookPlace } from "./place";
import { hashOf } from "./useRouterPlayNavigation";

/** How a play is open: to be read, or to be changed. */
export type PlayMode = "view" | "edit";

type ModeSwitchProps = {
  readonly playbookId: string;
  readonly mode: PlayMode;
  /** The play the switch is of, which the other way opens too. */
  readonly playId: string;
};

// The two ways a play is open: View, the play as a reader gets it, and Edit, where it is changed.
// The switch stands on the play's own bar, under its name, since it is the play that is opened
// one way or the other: the playbook around it, its header and its list, stays as it is. Each way
// has an address, so a reload and a link keep it.
export function ModeSwitch({ playbookId, mode, playId }: ModeSwitchProps) {
  const place = usePlaybookPlace();
  const hash = hashOf(playId);

  return (
    <nav className="segmented" aria-label="Mode">
      <Link
        to={{ pathname: place.viewPath(playbookId), hash }}
        className="segment"
        aria-current={mode === "view" ? "page" : undefined}
      >
        View
      </Link>
      <Link
        to={{ pathname: place.editPath(playbookId), hash }}
        className="segment"
        aria-current={mode === "edit" ? "page" : undefined}
      >
        Edit
      </Link>
    </nav>
  );
}
