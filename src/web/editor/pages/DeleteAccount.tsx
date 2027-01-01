import { type FormEvent, useEffect, useId, useState } from "react";
import { Link } from "react-router";
import type { DeleteAccountRequest, OwnedPlaybook, Profile } from "../../../shared/api";
import { thenRecord } from "../../usage/usage";
import { useDocumentTitle } from "../../useDocumentTitle";
import { ApiError, deleteAccount, getOwnedPlaybooks, getProfile } from "../api";
import { authClient } from "../auth-client";
import { sharePath } from "../playbook/PlaybookSharing";

type Loaded = {
  readonly profile: Profile;
  readonly playbooks: readonly OwnedPlaybook[];
};

type PageState =
  | { readonly status: "loading" }
  | { readonly status: "load-failed" }
  | ({ readonly status: "ready"; readonly notice: string | null } & Loaded)
  | ({ readonly status: "deleting" } & Loaded)
  | { readonly status: "deleted" };

async function load(signal?: AbortSignal): Promise<Loaded> {
  const [{ profile }, { playbooks }] = await Promise.all([
    getProfile(signal),
    getOwnedPlaybooks(signal),
  ]);
  return { profile, playbooks };
}

// How a request that failed left the account. Some of the playbooks can be gone, so they are read
// again. The session goes with the account: when it is gone too, the account was
// deleted and only the answer was lost, unless the request itself was refused for want of one.
async function readAfterFailure(error: unknown, previous: Loaded): Promise<PageState> {
  const code = error instanceof ApiError ? error.code : "unknown";
  if (code === "unauthorized") {
    return {
      status: "ready",
      notice: "You were signed out. Sign in again to check whether your account was deleted.",
      ...previous,
    };
  }
  const notice =
    code === "playbooks_changed"
      ? "Your playbooks or the people they're shared with changed while this page was open. Check them again."
      : "Couldn't finish deleting your account. Try again.";
  try {
    return { status: "ready", notice, ...(await load()) };
  } catch (loadError) {
    const isSessionGone = loadError instanceof ApiError && loadError.status === 401;
    return isSessionGone ? { status: "deleted" } : { status: "ready", notice, ...previous };
  }
}

function describeSharing(count: number): string {
  if (count === 0) return "Only you";
  return count === 1 ? "Shared with 1 person" : `Shared with ${count} people`;
}

// The session cookie is cleared by signing out, although the session behind it is gone already.
// The page is loaded anew either way, so nothing of the account stays in memory.
function leave() {
  void authClient.signOut().finally(() => window.location.assign("/"));
}

// /profile/delete: what goes with the account, and the user ID typed as the confirmation. A
// playbook is not handed over here but where it is shared, which every playbook links to. The page
// stands outside ProfileGate, for a user who never chose a user ID,
// and so without the header's account menu.
export function DeleteAccount() {
  useDocumentTitle("Delete account");
  const [state, setState] = useState<PageState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((loaded) => setState({ status: "ready", notice: null, ...loaded }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "load-failed" });
      });
    return () => controller.abort();
  }, []);

  const submit = (loaded: Loaded, body: DeleteAccountRequest) => {
    setState({ status: "deleting", ...loaded });
    void deleteAccount(body)
      .then(thenRecord({ name: "account_deleted" }))
      .then((): PageState => ({ status: "deleted" }))
      .catch((error: unknown) => readAfterFailure(error, loaded))
      .then(setState);
  };

  if (state.status === "deleted") {
    return (
      <main className="field-screen">
        <div>
          <h1>Account deleted</h1>
          <p role="status">Your account has been deleted. Thanks for using AirRaid.</p>
          <button type="button" className="button button-primary" onClick={leave}>
            Done
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      <header className="app-header">
        <nav className="app-header-path" aria-label="Breadcrumb">
          <Link to="/playbooks" className="app-header-brand">
            AirRaid
          </Link>
          <span className="app-header-separator" aria-hidden="true">
            /
          </span>
          <Link to="/profile" className="link-button">
            Settings
          </Link>
        </nav>
      </header>
      <main className="page page-narrow">
        <h1>Delete account</h1>
        {state.status === "loading" && <p className="muted">Loading your playbooks…</p>}
        {state.status === "load-failed" && (
          <p className="notice notice-error">Couldn't load your playbooks. Reload the page.</p>
        )}
        {(state.status === "ready" || state.status === "deleting") && (
          <DeleteAccountForm
            profile={state.profile}
            playbooks={state.playbooks}
            isDeleting={state.status === "deleting"}
            notice={state.status === "ready" ? state.notice : null}
            onSubmit={(body) => submit(state, body)}
          />
        )}
      </main>
    </>
  );
}

type DeleteAccountFormProps = Loaded & {
  readonly isDeleting: boolean;
  /** Why the last try did not go through. */
  readonly notice: string | null;
  readonly onSubmit: (body: DeleteAccountRequest) => void;
};

function DeleteAccountForm({
  profile,
  playbooks,
  isDeleting,
  notice,
  onSubmit,
}: DeleteAccountFormProps) {
  const confirmId = useId();
  const confirmHintId = useId();
  const [typed, setTyped] = useState("");
  const isShared = playbooks.some((playbook) => playbook.members.length > 0);
  const expected = profile.handle ?? profile.email;
  const isConfirmed = typed.trim().toLowerCase() === expected.toLowerCase();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isConfirmed) return;
    onSubmit({
      playbooks: playbooks.map(({ id, members }) => ({
        id,
        memberIds: members.map((member) => member.userId),
      })),
    });
  };

  return (
    <form onSubmit={submit}>
      <p>
        Your profile and sign-in will be deleted right away, on every device. This can't be undone.
      </p>
      <p className="muted">
        Playbooks you joined stay with their owners, along with the plays you drew in them.
      </p>

      {playbooks.length > 0 && (
        <section className="page-section">
          <h2>Playbooks that will be deleted</h2>
          <p className="muted">
            Their plays will be deleted too, and their view links will stop working. To keep a
            playbook for the people it's shared with, open Share and make one of them the owner
            first.
          </p>
          <ul className="member-list">
            {playbooks.map((playbook) => (
              <li key={playbook.id} className="member-item">
                <span className="member-name">{playbook.title}</span>
                <span className="muted">{describeSharing(playbook.members.length)}</span>
                <Link
                  to={sharePath(playbook.id)}
                  className="button button-small"
                  aria-label={`Share ${playbook.title}`}
                >
                  Share
                </Link>
              </li>
            ))}
          </ul>
          {isShared && (
            <p className="notice notice-warn">
              People in your shared playbooks will lose access too, and AirRaid won't notify them.
            </p>
          )}
        </section>
      )}

      <section className="page-section form">
        <div className="field">
          <label htmlFor={confirmId}>{profile.handle === null ? "Email" : "User ID"}</label>
          <input
            id={confirmId}
            value={typed}
            required
            disabled={isDeleting}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={confirmHintId}
            onChange={(event) => setTyped(event.target.value)}
          />
          <p id={confirmHintId} className="field-hint">
            Type {expected} to confirm.
          </p>
        </div>
        <div role="status">
          {isDeleting && <p className="muted">Deleting…</p>}
          {notice !== null && <p className="notice notice-error">{notice}</p>}
        </div>
        <div className="form-actions">
          <button
            type="submit"
            className="button button-danger"
            disabled={!isConfirmed || isDeleting}
          >
            Delete account
          </button>
          <Link to="/profile" className="button button-quiet">
            Cancel
          </Link>
        </div>
      </section>
    </form>
  );
}
