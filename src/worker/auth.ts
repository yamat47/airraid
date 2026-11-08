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
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    // BETTER_AUTH_URL is trusted by itself. The workers.dev host is added because the Worker answers
    // there too, before the custom domain exists; sign-in still completes on BETTER_AUTH_URL, which
    // is the redirect URI registered with Google.
    trustedOrigins: ["https://airraid.*.workers.dev"],
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type SessionUser = Auth["$Infer"]["Session"]["user"];

// One instance per isolate. The bindings object is the same for every request an isolate serves, and
// betterAuth() builds its routes and checks the schema when it is created, not per request.
const instances = new WeakMap<Env, Auth>();

export function getAuth(env: Env): Auth {
  const cached = instances.get(env);
  if (cached !== undefined) return cached;
  const auth = createAuth(env);
  instances.set(env, auth);
  return auth;
}
