import { fromBase64Url, randomBytes, toBase64Url } from "./base64url";

// PBKDF2-HMAC-SHA-256 through WebCrypto, which is what the Worker runtime has without a dependency
// ("Data" in docs/design.md). The count is what the Workers Free plan leaves room for: a request
// has 10 ms of CPU there, and 20,000 iterations take about 2.5 ms in workerd, where 100,000 take
// about 14 ms. The measurements behind the number, and how to repeat them, are in
// https://github.com/yamat47/airraid/pull/20. The count is written into the hash, so raising it
// later leaves old hashes valid.
const ALGORITHM = "pbkdf2-sha256";
const ITERATIONS = 20_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** The self-describing string stored as password_hash: algorithm, iterations, salt, hash. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, ITERATIONS);
  return [ALGORITHM, ITERATIONS, toBase64Url(salt), toBase64Url(hash)].join("$");
}

/** False for a wrong password and for a stored value this code cannot read. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, iterationsText, saltText, hashText] = stored.split("$");
  if (
    algorithm !== ALGORITHM ||
    iterationsText === undefined ||
    saltText === undefined ||
    hashText === undefined
  ) {
    return false;
  }
  const iterations = Number(iterationsText);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;
  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = fromBase64Url(saltText);
    expected = fromBase64Url(hashText);
  } catch {
    // atob throws on text that is not base64.
    return false;
  }
  const actual = await derive(password, salt, iterations);
  return (
    expected.byteLength === actual.byteLength && crypto.subtle.timingSafeEqual(expected, actual)
  );
}
