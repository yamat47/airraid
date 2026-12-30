import { type ReactNode, use, useActionState, useEffect, useId, useRef } from "react";
import { ADMIN_REASON_MAX_LENGTH } from "../../../shared/admin";
import { ApiError } from "../api";
import { AdminLockContext } from "./AdminLock";

type ActionDialogProps = {
  /** What is done, as the heading and the button say it: "Delete playbook KMTPDM". */
  readonly title: string;
  /** What it does to the account or the playbook, and what goes with it. */
  readonly children: ReactNode;
  /** A word the operator types before a change that cannot be taken back, and the label over it. */
  readonly confirmation?: { readonly label: string; readonly word: string };
  /** Sends the request. `form` holds the fields of `children` by their names. */
  readonly act: (reason: string, form: FormData) => Promise<void>;
  readonly onDone: () => void;
  readonly onClose: () => void;
};

function messageOf(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "unknown";
  if (code === "unknown_handle") return "No account has this user ID.";
  if (code === "already_member") return "This account is in the playbook already.";
  if (code === "playbooks_changed") {
    return "The account owns another playbook by now. Close this and look at the account again.";
  }
  if (code === "not_found") return "It is not there any more. Close this and reload the page.";
  return "This could not be done. Try again.";
}

// Every change the operator makes goes through this dialog: what it does, the reason, which the
// record keeps, and for a deletion a word to type. A native <dialog> opened as a modal, like the
// share dialog, and mounted only while it is open, so that it starts empty every time.
export function ActionDialog({
  title,
  children,
  confirmation,
  act,
  onDone,
  onClose,
}: ActionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lock = use(AdminLockContext);
  const titleId = useId();
  const reasonId = useId();
  const confirmationId = useId();

  // No close() on the way out: the element leaves the page with the component, and a close here
  // would report "closed" to the parent when React runs the effect twice in development.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  const [failure, submit, isPending] = useActionState(
    async (_previous: string | null, form: FormData) => {
      const reason = form.get("reason");
      if (typeof reason !== "string" || reason.trim() === "") return "Say why.";
      if (confirmation !== undefined && form.get("confirmation") !== confirmation.word) {
        return `Type ${confirmation.word} to confirm.`;
      }
      try {
        await act(reason, form);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          lock();
          return null;
        }
        return messageOf(error);
      }
      onDone();
      return null;
    },
    null,
  );

  return (
    <dialog ref={dialogRef} className="dialog" onClose={onClose} aria-labelledby={titleId}>
      <div className="dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="button button-small button-quiet" onClick={onClose}>
          Cancel
        </button>
      </div>
      <form className="form admin-action-form" action={submit}>
        <div className="admin-action-text">{children}</div>
        <div className="field">
          <label htmlFor={reasonId}>Reason</label>
          <textarea
            id={reasonId}
            name="reason"
            rows={3}
            maxLength={ADMIN_REASON_MAX_LENGTH}
            required
          />
          <p className="field-hint">Kept in the record: the inquiry this answers, or the term.</p>
        </div>
        {confirmation !== undefined && (
          <div className="field">
            <label htmlFor={confirmationId}>{confirmation.label}</label>
            <input id={confirmationId} name="confirmation" autoComplete="off" required />
          </div>
        )}
        {failure !== null && (
          <p className="field-error" role="alert">
            {failure}
          </p>
        )}
        <div className="form-actions">
          <button
            type="submit"
            className={
              confirmation === undefined
                ? "button button-small button-primary"
                : "button button-small button-danger"
            }
            disabled={isPending}
          >
            {title}
          </button>
        </div>
      </form>
    </dialog>
  );
}
