import type { SaveStatus as Status } from "./useSaver";

type SaveStatusProps = {
  readonly status: Status;
  readonly onRetry: () => void;
};

function describeStatus(
  status: Status,
): { readonly text: string; readonly className: string } | null {
  switch (status) {
    case "idle":
      return null;
    case "pending":
      return { text: "Unsaved changes", className: "" };
    case "saving":
      return { text: "Saving…", className: "" };
    case "saved":
      return { text: "Saved", className: "save-status-ok" };
    case "conflict":
      return { text: "Saved after a conflict", className: "save-status-warn" };
    case "error":
      return { text: "Not saved", className: "save-status-error" };
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

// The element stays in the DOM through every state, including idle, because a live region announces
// changes to its contents, not its arrival.
export function SaveStatus({ status, onRetry }: SaveStatusProps) {
  const shown = describeStatus(status);

  return (
    <span className={`save-status ${shown?.className ?? ""}`.trim()} role="status">
      {shown?.text}
      {status === "error" && (
        <button type="button" className="button button-small button-quiet" onClick={onRetry}>
          Try again
        </button>
      )}
    </span>
  );
}
