import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { account, session, user, verification } from "../../drizzle/schema";
import { createDb } from "./db";

// Where api.ts mounts Better Auth's handler, which is also the default the React client assumes.
export const AUTH_BASE_PATH = "/api/auth";

function createAuth(env: Env) {
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: AUTH_BASE_PATH,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(createDb(env.DB), {
      provider: "sqlite",
      schema: { user, session, account, verification },
    }),
    // The user ID is written by PUT /api/me alone, which checks its shape and answers a taken one
    // (src/worker/profile.ts), so Better Auth reads the column and takes no value for it.
    user: {
      additionalFields: {
        handle: { type: "string", required: false, input: false },
        // Written by the operator's routes alone (admin-actions.ts). It is read here so that the
        // session says whether the account is suspended.
        suspendedAt: { type: "date", required: false, input: false },
      },
    },
    // The name is written by PUT /api/me alone as well, under its length rule. Better Auth's own
    // route for it would take a name of any length, and other members read that name.
    disabledPaths: ["/update-user"],
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type SessionUser = Auth["$Infer"]["Session"]["user"];

// One instance per isolate: betterAuth() builds its routes and checks the schema when it is created,
// not per request. The key is the database binding, which is the same for every request an isolate
// serves. The bindings object is not: the monitoring SDK wraps it anew for each request.
const instances = new WeakMap<D1Database, Auth>();

export function getAuth(env: Env): Auth {
  const cached = instances.get(env.DB);
  if (cached !== undefined) return cached;
  const auth = createAuth(env);
  instances.set(env.DB, auth);
  return auth;
}
