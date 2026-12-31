import { authClient } from "../editor/auth-client";

// The one thing the sample has that a playbook of one's own does not: a notice above what is
// published that says what the page is and where a playbook of one's own starts. It stands where
// View tells a signed-in user of unpublished changes, in the same frame. Someone who is signed in
// already has a place for their own, so they are sent to it. Until the session is known the notice
// holds no button, which is a blank for a moment and not a button that changes under the pointer.
export function SampleNotice() {
  const { data: session, isPending } = authClient.useSession();

  // Google sends the browser back to Better Auth, which then opens the list of playbooks: a new
  // user chooses a user ID there and finds this same sample offered as their own.
  const signIn = () => {
    void authClient.signIn.social({ provider: "google", callbackURL: "/playbooks" });
  };

  return (
    <div className="published-banner notice" role="note">
      <span>This is a sample playbook.</span>
      {!isPending && (
        <span className="notice-actions">
          {session === null ? (
            <button type="button" className="button button-small button-primary" onClick={signIn}>
              Make your own
            </button>
          ) : (
            <a className="button button-small" href="/playbooks">
              Go to your playbooks
            </a>
          )}
        </span>
      )}
    </div>
  );
}
