import type { MouseEvent } from "react";
import { Link } from "react-router";

type ModeSwitchProps = {
  readonly playbookId: string;
  readonly mode: "view" | "edit";
  /** What the draft is called: "Draft" to a coach who reads it and cannot change it. */
  readonly editLabel?: "Edit" | "Draft";
  /** Whether anything is published. Until then there is nothing for View to show. */
  readonly canView: boolean;
  /**
   * Opens View in place of the link's own navigation. Edit passes it, to send what is still
   * waiting to be saved before View reads the playbook.
   */
  readonly onOpenView?: () => void;
};

// The two ways a coach has a playbook open: View, which is the published version as the players
// see it, and Edit, which is the draft. The same control sits in the header of both.
export function ModeSwitch({
  playbookId,
  mode,
  editLabel = "Edit",
  canView,
  onOpenView,
}: ModeSwitchProps) {
  const openView = (event: MouseEvent<HTMLAnchorElement>) => {
    // A click that opens a tab or a window stays the browser's.
    const isPlainClick =
      event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    if (onOpenView === undefined || !isPlainClick) return;
    event.preventDefault();
    onOpenView();
  };

  return (
    <nav className="mode-switch" aria-label="Mode">
      {canView ? (
        <Link
          to={`/playbooks/${playbookId}`}
          className="mode-switch-option"
          aria-current={mode === "view" ? "page" : undefined}
          onClick={openView}
        >
          View
        </Link>
      ) : (
        <span
          className="mode-switch-option mode-switch-option-off"
          title="Nothing is published yet"
        >
          View
        </span>
      )}
      <Link
        to={`/playbooks/${playbookId}/edit`}
        className="mode-switch-option"
        aria-current={mode === "edit" ? "page" : undefined}
      >
        {editLabel}
      </Link>
    </nav>
  );
}
