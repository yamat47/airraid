import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { InvitationResponse } from "../../../shared/api";
import { PageLoading } from "../../PageLoading";
import { thenRecord } from "../../usage/usage";
import { useDocumentTitle } from "../../useDocumentTitle";
import { ApiError, getInvitation, joinPlaybook } from "../api";
import { authClient, isSuspended } from "../auth-client";
import { ProfileGate } from "../profile/ProfileGate";
import { GoogleSignInButton } from "../ui/GoogleSignInButton";
import { InAppBrowserNotice } from "../ui/InAppBrowserNotice";
import { Suspended } from "./Suspended";

type JoinState =
  | { readonly status: "loading" }
  | { readonly status: "invalid" }
  | { readonly status: "error" }
  | {
      readonly status: "invited";
      readonly invitation: InvitationResponse;
      readonly isJoining: boolean;
      /** The last try to join did not go through. */
      readonly hasFailed: boolean;
    };

// What the tab calls the page, before the sign-in and after it.
const INVITATION = "Invitation";

// /join/<token>: a signed-in user reads which playbook the link invites them to, and joins it or
// does not. Someone who is not signed in sees the sign-in button, and Google brings them back here
// through callbackURL. A user who signs in for the first time chooses their user ID before
// joining (ProfileGate), since the other members see them by it.
export function Join() {
  const { token } = useParams();
  const inviteToken = token ?? "";
  const { data: session, isPending } = authClient.useSession();

  if (isPending) return <PageLoading />;
  if (session === null) return <SignInToJoin inviteToken={inviteToken} />;

  if (isSuspended(session.user)) return <Suspended />;

  return (
    <ProfileGate>
      <Invitation inviteToken={inviteToken} />
    </ProfileGate>
  );
}

function SignInToJoin({ inviteToken }: { readonly inviteToken: string }) {
  useDocumentTitle(INVITATION);

  const signIn = () => {
    void authClient.signIn.social({
      provider: "google",
      callbackURL: `/join/${encodeURIComponent(inviteToken)}`,
    });
  };

  return (
    <main className="field-screen">
      <div>
        <h1>AirRaid</h1>
        <p>You've been invited to a playbook. Sign in to see the invitation.</p>
        <InAppBrowserNotice />
        <GoogleSignInButton onClick={signIn} />
        <p className="field-screen-terms">
          <Link to="/terms">Terms of use</Link>
          <Link to="/privacy">Privacy policy</Link>
        </p>
      </div>
    </main>
  );
}

// Opening a link joins nothing by itself: a link can be passed on, and a user should know which
// playbook they are about to be in, and whose, before they are in it.
function Invitation({ inviteToken }: { readonly inviteToken: string }) {
  useDocumentTitle(INVITATION);
  const navigate = useNavigate();
  const [state, setState] = useState<JoinState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getInvitation(inviteToken, controller.signal)
      .then((invitation) => {
        // A user who is in the playbook already has nothing to decide.
        if (invitation.membership !== null) {
          void navigate(`/playbooks/${invitation.playbook.id}`, { replace: true });
          return;
        }
        setState({ status: "invited", invitation, isJoining: false, hasFailed: false });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const isInvalid = error instanceof ApiError && error.status === 404;
        setState({ status: isInvalid ? "invalid" : "error" });
      });
    return () => controller.abort();
  }, [inviteToken, navigate]);

  const join = (invitation: InvitationResponse) => {
    setState({ status: "invited", invitation, isJoining: true, hasFailed: false });
    joinPlaybook(inviteToken)
      .then(thenRecord({ name: "playbook_joined" }))
      .then(({ playbookId }) => navigate(`/playbooks/${playbookId}`, { replace: true }))
      .catch((error: unknown) => {
        // The link was switched off, or ran out, while the page was open.
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: "invalid" });
          return;
        }
        setState({ status: "invited", invitation, isJoining: false, hasFailed: true });
      });
  };

  return (
    <main className="field-screen">
      <div>
        <h1>AirRaid</h1>
        {state.status === "loading" && <p>Loading the invitation…</p>}
        {state.status === "invalid" && (
          <>
            <p>This invite link no longer works. Ask the playbook's owner for a new one.</p>
            <Link to="/playbooks" className="button button-primary">
              Your playbooks
            </Link>
          </>
        )}
        {state.status === "error" && (
          <p>Couldn't load the invitation. Reload the page to try again.</p>
        )}
        {state.status === "invited" && (
          <>
            <h2>Join "{state.invitation.playbook.title}"?</h2>
            <p>
              {state.invitation.owner.name}
              {state.invitation.owner.handle !== null && ` (@${state.invitation.owner.handle})`}{" "}
              owns this playbook. You'll join as an editor, so you can draw, edit, and publish its
              plays.
            </p>
            {state.hasFailed && (
              <p className="notice notice-error" role="status">
                Couldn't join the playbook. Try again.
              </p>
            )}
            <div className="field-screen-actions">
              <button
                type="button"
                className="button button-primary"
                disabled={state.isJoining}
                onClick={() => join(state.invitation)}
              >
                Join
              </button>
              <Link to="/playbooks" className="button button-quiet">
                Not now
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
