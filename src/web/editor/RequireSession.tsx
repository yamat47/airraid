import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { PageLoading } from "../PageLoading";
import { authClient, isSuspended } from "./auth-client";
import type { LandingState } from "./pages/Landing";
import { Suspended } from "./pages/Suspended";

// Layout route of the pages that need a signed-in user. The landing page is not rendered while the
// session is being fetched, so a signed-in user does not see it flash before the redirect. Each
// page renders the header itself (AppHeader), with its own controls in it.
export function RequireSession() {
  const { data: session, isPending, error } = authClient.useSession();
  const location = useLocation();
  // Whether a session was seen on this page. One that ends after that mostly ended here, by
  // signing out or by deleting the account.
  const [hasBeenSignedIn, setHasBeenSignedIn] = useState(false);
  if (session !== null && !hasBeenSignedIn) setHasBeenSignedIn(true);

  if (isPending) return <PageLoading />;
  // The request for the session failed, which does not say the user is signed out. The landing page
  // would offer a signed-in coach "Sign in" and drop the address they came for.
  if (session === null && error !== null) {
    return (
      <main className="page">
        <p className="notice notice-error">
          Couldn't check whether you're signed in. Reload the page.
        </p>
      </main>
    );
  }
  if (session === null) {
    // Someone who arrived signed out asked for this address: a coach who was sent a link to a
    // playbook, a bookmark opened after the session ran out. The landing page takes the address
    // along, and signing in ends on it. A session that ended while the page was open takes no
    // address: the coach asked to leave, and the next sign-in, which may be another coach's,
    // starts at the list.
    const state: LandingState | undefined = hasBeenSignedIn
      ? undefined
      : { askedFor: `${location.pathname}${location.search}${location.hash}` };
    return <Navigate to="/" replace state={state} />;
  }
  // Before any page asks the Worker for something: every answer would be the same refusal.
  if (isSuspended(session.user)) return <Suspended />;

  return <Outlet />;
}
