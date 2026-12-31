import { Link } from "react-router";
import { usePlaybookPlace } from "./place";

type ModeSwitchProps = {
  readonly playbookId: string;
  readonly mode: "view" | "edit";
  /** Whether anything is published. Until then there is nothing for View to show. */
  readonly canView: boolean;
};

// The two ways a coach has a playbook open: View, which is the published version as the players
// see it, and Edit, which is the draft. The same control sits in the header of both.
export function ModeSwitch({ playbookId, mode, canView }: ModeSwitchProps) {
  const place = usePlaybookPlace();

  return (
    <nav
      className={place.offersEditOnPhone ? "mode-switch" : "mode-switch mode-switch-not-on-phone"}
      aria-label="Mode"
    >
      {canView ? (
        <Link
          to={place.viewPath(playbookId)}
          className="mode-switch-option"
          aria-current={mode === "view" ? "page" : undefined}
        >
          View
        </Link>
      ) : (
        <span
          className="mode-switch-option mode-switch-option-off"
          title="Nothing is published yet, so there's nothing to view"
        >
          View
        </span>
      )}
      <Link
        to={place.editPath(playbookId)}
        className="mode-switch-option"
        aria-current={mode === "edit" ? "page" : undefined}
      >
        Edit
      </Link>
    </nav>
  );
}
