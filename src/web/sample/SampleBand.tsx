import { authClient } from "../editor/auth-client";

// The one thing the sample has that a shared playbook does not: a strip above it that says what
// the page is and where a playbook of one's own starts. Someone who is signed in already has that
// place, so they are sent to it. Until the session is known the strip holds no button, which is
// a blank for a moment and not a button that changes under the pointer.
export function SampleBand() {
  const { data: session, isPending } = authClient.useSession();

  // Google sends the browser back to Better Auth, which then opens the list of playbooks: a new
  // user chooses a user ID there and finds this same sample offered as their own.
  const signIn = () => {
    void authClient.signIn.social({ provider: "google", callbackURL: "/playbooks" });
  };

  return (
    <aside className="sample-band" aria-label="About this page">
      <p>
        <a className="sample-band-brand" href="/">
          AirRaid
        </a>
        <span>This is a sample playbook.</span>
      </p>
      {!isPending &&
        (session === null ? (
          <button type="button" className="view-button sample-band-action" onClick={signIn}>
            Make your own
          </button>
        ) : (
          <a className="view-button sample-band-action" href="/playbooks">
            Go to your playbooks
          </a>
        ))}
    </aside>
  );
}
