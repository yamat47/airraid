import { createAuthClient } from "better-auth/react";

// Talks to Better Auth at /api/auth on the page's own origin (the defaults), so no URL is configured.
// useSession() is one store shared by every component that reads it.
export const authClient = createAuthClient();

// The session answers the user with the fields the Worker added to it (src/worker/auth.ts), which
// the client's type does not list. `suspendedAt` is set while the operator has the account
// suspended.
export function isSuspended(user: object): boolean {
  return "suspendedAt" in user && user.suspendedAt != null;
}
