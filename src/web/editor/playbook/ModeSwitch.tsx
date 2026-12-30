import { Link } from "react-router";

type ModeSwitchProps = {
  readonly playbookId: string;
  readonly mode: "view" | "edit";
  /** Whether anything is published. Until then there is nothing for View to show. */
  readonly canView: boolean;
};

// The two ways a coach has a playbook open: View, which is the published version as the players
// see it, and Edit, which is the draft. The same control sits in the header of both.
export function ModeSwitch({ playbookId, mode, canView }: ModeSwitchProps) {
  return (
    <nav className="mode-switch" aria-label="Mode">
      {canView ? (
        <Link
          to={`/playbooks/${playbookId}`}
          className="mode-switch-option"
          aria-current={mode === "view" ? "page" : undefined}
        >
          View
        </Link>
      ) : (
        <span
          className="mode-switch-option mode-switch-option-off"
          title="View shows the published version, and nothing is published yet"
        >
          View
        </span>
      )}
      <Link
        to={`/playbooks/${playbookId}/edit`}
        className="mode-switch-option"
        aria-current={mode === "edit" ? "page" : undefined}
      >
        Edit
      </Link>
    </nav>
  );
}
