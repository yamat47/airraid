import { Navigate, Outlet } from "react-router";
import { authClient, isSuspended } from "./auth-client";
import { Suspended } from "./pages/Suspended";

// Layout route of the pages that need a signed-in user. Nothing is rendered while the session is
// being fetched, so a signed-in user does not see the landing page flash before the redirect. Each
// page renders the header itself (AppHeader), with its own controls in it.
export function RequireSession() {
  const { data: session, isPending, error } = authClient.useSession();

  if (isPending) return null;
  // The request for the session failed, which does not say the user is signed out. The landing page
  // would offer a signed-in coach "Sign in" and drop the address they came for.
  if (session === null && error !== null) {
    return (
      <main className="page">
        <p className="notice notice-error">Your session could not be checked. Reload the page.</p>
      </main>
    );
  }
  if (session === null) return <Navigate to="/" replace />;
  // Before any page asks the Worker for something: every answer would be the same refusal.
  if (isSuspended(session.user)) return <Suspended />;

  return <Outlet />;
}
