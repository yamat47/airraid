import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { identifyUser, recordPage } from "../usage/usage";
import { authClient } from "./auth-client";

// Layout route over every page of an entry that has a router: records each page as it is come to,
// and whose records they are ("Usage records" in docs/design.md). The first page waits until the
// session is known, so that the page a signed-in user arrives on is recorded as theirs.
export function RecordedPages() {
  const { pathname, search } = useLocation();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    identifyUser(userId);
  }, [userId]);

  useEffect(() => {
    if (isPending) return;
    recordPage(new URL(`${pathname}${search}`, window.location.origin));
  }, [pathname, search, isPending]);

  return <Outlet />;
}
