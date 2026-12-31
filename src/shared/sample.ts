// What the page and the sample's API (src/sample/api.ts) know of each other. The API is written
// against the Worker's runtime types and the page against the DOM's, so this is all the two
// compile against in common.

export type SampleApi = {
  /** Answers a request for a path under /api as the Worker does. */
  readonly fetch: (request: Request) => Promise<Response>;
};

/** Starts the API over an empty database. `wasmUrl` is where the page finds SQLite's binary. */
export type StartSampleApi = (options: { readonly wasmUrl: string }) => Promise<SampleApi>;

// Whoever opened the sample: the one user its API knows, who owns the sample playbook. The page
// names the same user where a screen asks who is signed in.
export const SAMPLE_USER = {
  id: "sample-user",
  name: "You",
  handle: "you",
  email: "you@sample.invalid",
} as const;
