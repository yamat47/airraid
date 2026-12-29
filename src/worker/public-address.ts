import type { MiddlewareHandler } from "hono";

// airraid.yamat47.me is a CloudFront distribution that relays to the Worker's workers.dev hostname
// ("The public address" in docs/design.md), so a request reads as one to workers.dev whichever
// address was opened. The distribution adds this header (cloudfront.tf in infra-yamat47).
const RELAY_HEADER = "x-airraid-host";

function isRelayed(request: Request): boolean {
  return request.headers.has(RELAY_HEADER);
}

/**
 * Sends a page opened at the workers.dev address, where view and invite links were handed out
 * before the move, to the same page at the public one.
 */
export const redirectToPublicAddress: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const url = new URL(c.req.url);
  if (isRelayed(c.req.raw) || !url.hostname.endsWith(".workers.dev")) return next();

  // Not a permanent redirect: a browser keeps one, and could not be called back from an address
  // that stopped working.
  return c.redirect(new URL(url.pathname + url.search, c.env.BETTER_AUTH_URL).toString(), 302);
};

/**
 * The request with the visitor's address alone in X-Forwarded-For. Behind the relay the header
 * ends in the visitor and then CloudFront, and Better Auth reads no address from a list, which
 * would put every coach in one bucket of its rate limit.
 */
export function withVisitorAddress(request: Request): Request {
  if (!isRelayed(request)) return request;

  // What comes before these two was sent by the visitor and can say anything.
  const visitor = request.headers.get("x-forwarded-for")?.split(",").at(-2)?.trim();
  const headers = new Headers(request.headers);
  if (visitor === undefined) headers.delete("x-forwarded-for");
  else headers.set("x-forwarded-for", visitor);
  return new Request(request, { headers });
}
