import { Navigate } from "react-router";
import { authClient } from "../auth-client";

export function Landing() {
  const { data: session, isPending } = authClient.useSession();

  if (session !== null && !isPending) return <Navigate to="/playbooks" replace />;

  // Google sends the browser back to /api/auth/callback/google, and Better Auth then redirects to
  // callbackURL.
  const signIn = () => {
    void authClient.signIn.social({ provider: "google", callbackURL: "/playbooks" });
  };

  return (
    <main className="field-screen">
      <div>
        <h1>Airraid</h1>
        <p>
          Gather your plays into a playbook, work on it with your staff, and hand it to the players
          as a link or a PDF.
        </p>
        <button type="button" className="button" onClick={signIn} disabled={isPending}>
          Sign in with Google
        </button>
      </div>
    </main>
  );
}
