import { Link } from "react-router";
import { usePlaybookPlace } from "./place";

type ModeSwitchProps = {
  readonly playbookId: string;
  readonly mode: "view" | "edit";
  /** Whether anything is published. Until then there is nothing for View to show. */
  readonly canView: boolean;
};

// The two ways a user has a playbook open: View, which is the published version as the viewers
// see it, and Edit, which is the draft. The same control sits in the header of both.
export function ModeSwitch({ playbookId, mode, canView }: ModeSwitchProps) {
  const place = usePlaybookPlace();

  return (
    <nav
      className={place.offersEditOnPhone ? "tabs" : "tabs mode-switch-not-on-phone"}
      aria-label="Mode"
    >
      {canView ? (
        <Link
          to={place.viewPath(playbookId)}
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
        to={place.editPath(playbookId)}
        className="tab"
        aria-current={mode === "edit" ? "page" : undefined}
      >
        Edit
      </Link>
    </nav>
  );
}
