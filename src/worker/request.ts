import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";
import { type ApiErrorCode, type ApiErrorResponse, isApiErrorCode } from "../shared/api";

// An error answer of the API. answerError turns it into the ApiErrorResponse shape, with `error`
// as the body.
export function apiError(status: ContentfulStatusCode, error: ApiErrorCode): HTTPException {
  return new HTTPException(status, { message: error });
}

/**
 * The answer to what a handler threw, for onError of the application the routes are mounted in.
 * The handlers throw apiError for the answers they do not build themselves. Anything else is a
 * bug: it is logged and hidden from the client.
 */
export function answerError(error: unknown, c: Context): Response {
  // An HTTPException that is not one of ours (Hono throws its own) keeps its status and gets no
  // code of its own: its message is a sentence, not part of the contract.
  if (error instanceof HTTPException) {
    const code = isApiErrorCode(error.message) ? error.message : "internal_error";
    return c.json<ApiErrorResponse>({ error: code }, error.status);
  }
  console.error(error);
  return c.json<ApiErrorResponse>({ error: "internal_error" }, 500);
}

/** The answer to a path no route has, for notFound of the application. */
export function answerNotFound(c: Context): Response {
  return c.json<ApiErrorResponse>({ error: "not_found" }, 404);
}

export async function parseJsonBody<Output>(
  c: Context,
  schema: z.ZodType<Output>,
): Promise<Output> {
  let json: unknown;
  try {
    json = await c.req.json();
  } catch {
    throw apiError(400, "invalid_json");
  }
  const result = schema.safeParse(json);
  if (!result.success) throw apiError(400, "invalid_body");
  return result.data;
}
