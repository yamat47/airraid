import { callApi } from "./api";
import { signInUser, type TestUser } from "./users";
import { unlockCookieOf } from "./view-links";

// The passphrase and the operator list are bindings of vitest.config.ts.
export const PASSPHRASE = "a-passphrase-for-the-tests";

// An address is one user's, so the operator is signed in once and every test of a file goes on
// as them.
let signedInOperator: Promise<TestUser> | undefined;
export function signInOperator(): Promise<TestUser> {
  signedInOperator ??= signInUser("Operator", { email: "operator@example.com" });
  return signedInOperator;
}

export function typePassphrase(as: TestUser, password = PASSPHRASE): Promise<Response> {
  return callApi("/admin/unlock", { as, method: "POST", body: { password } });
}

/** The operator with the passphrase typed: their session and the unlock cookie. */
async function unlock(operator: TestUser): Promise<TestUser> {
  const response = await typePassphrase(operator);
  return { ...operator, cookie: `${operator.cookie}; ${unlockCookieOf(response)}` };
}

export async function signInUnlockedOperator(): Promise<TestUser> {
  return unlock(await signInOperator());
}

// Six letters no other test of the file uses: the tests share one database.
export function drawCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) =>
    "BCDFGHJKMNPQRSTVWXYZ".charAt(byte % 20),
  ).join("");
}
