import { Navigate, Outlet } from "react-router";
import { AppHeader } from "./AppHeader";
import { authClient } from "./auth-client";

// Layout route of the pages that need a signed-in user. Nothing is rendered while the session is
// being fetched, so a signed-in user does not see the landing page flash before the redirect.
export function RequireSession() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) return null;
  if (session === null) return <Navigate to="/" replace />;

  return (
    <>
      <AppHeader userName={session.user.name} />
      <Outlet />
    </>
  );
}
