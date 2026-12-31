// What the page and the sample's API (src/sample/api.ts) know of each other. The API is written
// against the Worker's runtime types and the page against the DOM's, so this is all the two
// compile against in common.

export type SampleApi = {
  /** Answers a request for a path under /api as the Worker does. */
  readonly fetch: (request: Request) => Promise<Response>;
};

/** Starts the API over an empty database. `wasmUrl` is where the page finds SQLite's binary. */
export type StartSampleApi = (options: { readonly wasmUrl: string }) => Promise<SampleApi>;
