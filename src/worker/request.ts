import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";
import type { ApiErrorCode } from "../shared/api";

// An error answer of the API. app.ts turns it into the ApiErrorResponse shape, with `error` as the body.
export function apiError(status: ContentfulStatusCode, error: ApiErrorCode): HTTPException {
  return new HTTPException(status, { message: error });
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
