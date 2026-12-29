import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { OwnedPlaybook, Profile } from "../../../shared/api";
import { ApiError, deleteAccount, getOwnedPlaybooks } from "../api";
import { authClient } from "../auth-client";

type DeleteAccountDialogProps = {
  readonly profile: Profile;
  readonly onClose: () => void;
};

type DialogState =
  | { readonly status: "loading" }
  | { readonly status: "load-failed" }
  | { readonly status: "ready"; readonly playbooks: readonly OwnedPlaybook[] }
  | { readonly status: "deleting"; readonly playbooks: readonly OwnedPlaybook[] }
  | { readonly status: "delete-failed"; readonly playbooks: readonly OwnedPlaybook[] }
  | { readonly status: "signed-out" }
  | { readonly status: "deleted" };

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

// What a failed request left behind. The session goes with the account, so one that is gone after
// a request it was good for means that the account was deleted and only the answer was lost.
async function readAfterFailure(playbooks: readonly OwnedPlaybook[]): Promise<DialogState> {
  try {
    const left = await getOwnedPlaybooks();
    return { status: "delete-failed", playbooks: left.playbooks };
  } catch (error) {
    return isUnauthorized(error) ? { status: "deleted" } : { status: "delete-failed", playbooks };
  }
}

function describeEditors(count: number): string {
  if (count === 0) return "Only you";
  return count === 1 ? "Shared with 1 coach" : `Shared with ${count} coaches`;
}

// The session cookie is cleared by signing out, although the session behind it is gone already.
// The page is loaded anew either way, so nothing of the account stays in memory.
function leave() {
  void authClient.signOut().finally(() => window.location.assign("/"));
}

// Deleting the account (PRD 3.1): what goes with it, and the user ID typed as the confirmation. A
// user who has not chosen one types the email instead. Mounted while open only, so every opening
// reads the playbooks again.
export function DeleteAccountDialog({ profile, onClose }: DeleteAccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, setState] = useState<DialogState>({ status: "loading" });

  useEffect(() => {
    // No close() in a cleanup: its close event arrives after StrictMode's second mount and would
    // close the dialog that has just opened. Unmounting takes the element out of the page anyway.
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getOwnedPlaybooks(controller.signal)
      .then(({ playbooks }) => setState({ status: "ready", playbooks }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "load-failed" });
      });
    return () => controller.abort();
  }, []);

  const confirmDelete = (playbooks: readonly OwnedPlaybook[]) => {
    const isRetry = state.status === "delete-failed";
    setState({ status: "deleting", playbooks });
    void deleteAccount()
      .then((): DialogState => ({ status: "deleted" }))
      .catch((error: unknown): DialogState | Promise<DialogState> => {
        if (!isUnauthorized(error)) return readAfterFailure(playbooks);
        // On a first try the session had ended before the request, which deleted nothing.
        return { status: isRetry ? "deleted" : "signed-out" };
      })
      .then(setState);
  };

  const isDeleted = state.status === "deleted";

  const handleClose = () => {
    // A browser lets a page refuse one Escape and closes the dialog on the next, which would hide
    // how the request ended.
    if (state.status === "deleting") dialogRef.current?.showModal();
    else if (isDeleted) leave();
    else onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (state.status === "deleting") event.preventDefault();
      }}
      onClose={handleClose}
    >
      <div className="dialog-header">
        <h2 id={titleId}>{isDeleted ? "Account deleted" : "Delete account"}</h2>
        <button
          type="button"
          className="button button-small button-quiet"
          disabled={state.status === "deleting"}
          onClick={() => dialogRef.current?.close()}
        >
          Close
        </button>
      </div>
      {state.status === "loading" && <p className="muted">Loading your playbooks.</p>}
      {state.status === "load-failed" && (
        <p className="notice notice-error">
          Your playbooks could not be loaded. Close this and try again.
        </p>
      )}
      {state.status === "signed-out" && (
        <p className="notice notice-error">
          You were signed out, and nothing was deleted. Sign in again to delete the account.
        </p>
      )}
      {isDeleted && <p role="status">Your account is gone. Thank you for using Airraid.</p>}
      {"playbooks" in state && (
        <DeleteAccountForm
          profile={profile}
          playbooks={state.playbooks}
          isDeleting={state.status === "deleting"}
          hasFailed={state.status === "delete-failed"}
          onConfirm={() => confirmDelete(state.playbooks)}
        />
      )}
    </dialog>
  );
}

type DeleteAccountFormProps = {
  readonly profile: Profile;
  readonly playbooks: readonly OwnedPlaybook[];
  readonly isDeleting: boolean;
  readonly hasFailed: boolean;
  readonly onConfirm: () => void;
};

function DeleteAccountForm({
  profile,
  playbooks,
  isDeleting,
  hasFailed,
  onConfirm,
}: DeleteAccountFormProps) {
  const inputId = useId();
  const hintId = useId();
  const [typed, setTyped] = useState("");
  const expected = profile.handle ?? profile.email;
  const isConfirmed = typed.trim().toLowerCase() === expected.toLowerCase();
  const isShared = playbooks.some((playbook) => playbook.editorCount > 0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isConfirmed) onConfirm();
  };

  return (
    <>
      <p>
        Your profile and your sign-in are deleted at once, on every device. This cannot be undone.
      </p>
      {playbooks.length > 0 && (
        <section className="dialog-section">
          <h3>Playbooks deleted with it</h3>
          <p className="muted">
            Their plays go too, and the players' links stop working. Save a PDF of what you want to
            keep.
          </p>
          <ul className="member-list delete-account-playbooks">
            {playbooks.map((playbook) => (
              <li key={playbook.id} className="member-item">
                <span className="member-name">{playbook.title}</span>
                <span className={playbook.editorCount > 0 ? "delete-account-shared" : "muted"}>
                  {describeEditors(playbook.editorCount)}
                </span>
              </li>
            ))}
          </ul>
          {isShared && (
            <p className="notice notice-warn">
              The coaches you share with lose these playbooks as well, and Airraid does not tell
              them. Tell them first.
            </p>
          )}
        </section>
      )}
      <form className="form dialog-section" onSubmit={submit}>
        <p className="muted">
          Playbooks you joined stay with their owners, and so do the plays you drew in them.
        </p>
        <div className="field">
          <label htmlFor={inputId}>{profile.handle === null ? "Email" : "User ID"}</label>
          <input
            id={inputId}
            value={typed}
            required
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hintId}
            onChange={(event) => setTyped(event.target.value)}
          />
          <p id={hintId} className="field-hint">
            Type {expected} to confirm.
          </p>
        </div>
        <div className="form-actions">
          <button
            type="submit"
            className="button button-small button-danger"
            disabled={!isConfirmed || isDeleting}
          >
            Delete account
          </button>
          <span className="form-status" role="status">
            {isDeleting && "Deleting"}
            {hasFailed && (
              <span className="field-error">
                The account could not be deleted completely. Try again.
              </span>
            )}
          </span>
        </div>
      </form>
    </>
  );
}
