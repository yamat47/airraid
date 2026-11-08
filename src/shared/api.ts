// Payloads of the JSON API under /api, shared by the Worker that produces them and the pages that read them.

export type HealthResponse = {
  readonly status: "ok";
};

export type ApiErrorResponse = {
  readonly error: string;
};
