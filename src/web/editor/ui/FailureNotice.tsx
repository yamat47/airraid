type FailureNoticeProps = {
  /** What could not be done, or null while there is nothing to say. */
  readonly message: string | null;
  readonly onDismiss: () => void;
};

// Says that something the user asked for was not done, next to where they asked: under the
// heading of a page, or inside the dialog they are in. The browser's alert said it over the
// whole page and had to be clicked away before anything else.
export function FailureNotice({ message, onDismiss }: FailureNoticeProps) {
  if (message === null) return null;

  return (
    <div className="notice notice-error failure-notice" role="alert">
      <span>{message}</span>
      <button type="button" className="button button-small button-quiet" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
