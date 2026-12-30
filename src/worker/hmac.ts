import { toBase64Url } from "./base64url";

/** HMAC-SHA-256 of the message under the secret, in base64url. */
export async function signHmac(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toBase64Url(new Uint8Array(signature));
}

/** Whether two strings are the same, in a time that does not depend on where they differ. */
export function isSameText(actual: string, expected: string): boolean {
  const encoder = new TextEncoder();
  const actualBytes = encoder.encode(actual);
  const expectedBytes = encoder.encode(expected);
  // The lengths are compared as bytes, not characters: timingSafeEqual throws when they differ,
  // and a made-up value with multibyte characters has more bytes than characters.
  return (
    actualBytes.byteLength === expectedBytes.byteLength &&
    crypto.subtle.timingSafeEqual(actualBytes, expectedBytes)
  );
}
