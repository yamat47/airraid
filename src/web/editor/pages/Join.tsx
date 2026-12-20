import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, joinPlaybook } from "../api";
import { authClient } from "../auth-client";
import { ProfileGate } from "../profile/ProfileGate";

type JoinState = "joining" | "invalid" | "error";

// /join/<token>: a signed-in user becomes an editor and lands in the playbook. Someone who is not
// signed in sees the sign-in button, and Google brings them back here through callbackURL. A coach
// who signs in for the first time chooses their user ID before joining (ProfileGate), since the
// other members see them by it.
export function Join() {
  const { token } = useParams();
  const inviteToken = token ?? "";
  const { data: session, isPending } = authClient.useSession();

  const signIn = () => {
    void authClient.signIn.social({
      provider: "google",
      callbackURL: `/join/${encodeURIComponent(inviteToken)}`,
    });
  };

  if (isPending) return null;
  if (session === null) {
    return (
      <main className="field-screen">
        <div>
          <h1>Airraid</h1>
          <p>You have been invited to edit a playbook. Sign in to join it.</p>
          <button type="button" className="button button-primary" onClick={signIn}>
            Sign in with Google
          </button>
        </div>
      </main>
    );
  }

  return (
    <ProfileGate>
      <JoinPlaybook inviteToken={inviteToken} />
    </ProfileGate>
  );
}

function JoinPlaybook({ inviteToken }: { readonly inviteToken: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<JoinState>("joining");

  useEffect(() => {
    let ignore = false;
    joinPlaybook(inviteToken)
      .then(({ playbookId }) => {
        if (!ignore) void navigate(`/playbooks/${playbookId}`, { replace: true });
      })
      .catch((error: unknown) => {
        if (ignore) return;
        const isInvalid = error instanceof ApiError && error.status === 404;
        setState(isInvalid ? "invalid" : "error");
      });
    return () => {
      ignore = true;
    };
  }, [inviteToken, navigate]);

  return (
    <main className="field-screen">
      <div>
        <h1>Airraid</h1>
        {state === "joining" && <p>Joining the playbook.</p>}
        {state === "invalid" && (
          <>
            <p>This invite link is no longer valid. Ask the owner for a new one.</p>
            <Link to="/playbooks" className="button button-primary">
              Your playbooks
            </Link>
          </>
        )}
        {state === "error" && (
          <p>The playbook could not be joined. Reload the page to try again.</p>
        )}
      </div>
    </main>
  );
}
