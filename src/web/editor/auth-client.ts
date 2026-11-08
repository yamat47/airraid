import { createAuthClient } from "better-auth/react";

// Talks to Better Auth at /api/auth on the page's own origin (the defaults), so no URL is configured.
// useSession() is one store shared by every component that reads it.
export const authClient = createAuthClient();
