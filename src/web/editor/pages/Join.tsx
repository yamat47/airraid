import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, joinPlaybook } from "../api";
import { authClient } from "../auth-client";

type JoinState = "joining" | "invalid" | "error";

// /join/<token>: a signed-in user becomes an editor and lands in the playbook. Someone who is not
// signed in sees the sign-in button, and Google brings them back here through callbackURL.
export function Join() {
  const { token } = useParams();
  const inviteToken = token ?? "";
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const [state, setState] = useState<JoinState>("joining");
  const isSignedIn = session !== null && !isPending;

  useEffect(() => {
    if (!isSignedIn) return;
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
  }, [isSignedIn, inviteToken, navigate]);

  const signIn = () => {
    void authClient.signIn.social({
      provider: "google",
      callbackURL: `/join/${encodeURIComponent(inviteToken)}`,
    });
  };

  if (isPending) return null;

  return (
    <main className="field-screen">
      <div>
        <h1>Airraid</h1>
        {session === null && (
          <>
            <p>You have been invited to edit a playbook. Sign in to join it.</p>
            <button type="button" className="button" onClick={signIn}>
              Sign in with Google
            </button>
          </>
        )}
        {session !== null && state === "joining" && <p>Joining the playbook.</p>}
        {session !== null && state === "invalid" && (
          <>
            <p>This invite link is no longer valid. Ask the owner for a new one.</p>
            <Link to="/playbooks" className="button">
              Your playbooks
            </Link>
          </>
        )}
        {session !== null && state === "error" && (
          <p>The playbook could not be joined. Reload the page to try again.</p>
        )}
      </div>
    </main>
  );
}
