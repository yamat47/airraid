// What the Worker (src/worker/monitoring.ts) and the browser (src/web/monitoring.ts) agree on when
// they send errors and traces to Better Stack ("Monitoring" in docs/design.md).

import type { ExhaustiveDataCollection } from "@sentry/browser";

// Where the reports go. It can only send, and the browser bundle carries it, so it is no secret.
// While it is empty nothing is sent.
const PRODUCTION_DSN: string =
  "https://apXCicMF7teCC7Vj9geu8qKq@s3029229.us-west-2a.betterstackdata.com/3029229";

// Vite replaces the condition in both bundles: the dev server and the tests report nothing.
export const MONITORING_DSN = import.meta.env.PROD ? PRODUCTION_DSN : "";

// The free plan holds 3 GB of traces, and every traced request costs the Worker some of its 10 ms
// of CPU. Errors are not sampled.
export const TRACES_SAMPLE_RATE = 0.2;

// Everything the SDK would collect about the person and the content of a request is off. The type
// makes the build fail when an update of the SDK adds a category, so that it is decided on here.
export const DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection;

const REPLACEMENTS: readonly (readonly [RegExp, string])[] = [
  // The token of a view or an invite link opens the playbook to whoever holds it, and the one of
  // a play link names a play.
  [/\/(v|join|p)\/[^/?#\s"']+/g, "/$1/[token]"],
  // Drizzle ends the message of a failed query with its parameters: emails, session tokens,
  // password hashes, whole plays.
  [/\nparams: [\s\S]*/g, "\nparams: [removed]"],
  // The SDK describes an element by its attributes, and a label can hold the title of a play.
  [/\[(aria-label|title|alt|name)="[^"]*"\]/g, "[$1]"],
];

function redactText(text: string): string {
  return REPLACEMENTS.reduce(
    (redacted, [pattern, replacement]) => redacted.replace(pattern, replacement),
    text,
  );
}

/** A copy of a report without the secrets and the playbook content its strings can carry. */
export function redact<T>(value: T): T;
export function redact(value: unknown): unknown {
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map((item) => redact(item));
  // Only plain objects are copied: the SDK keeps instances (a scope, a span) on an event, which it
  // removes itself before sending.
  if (
    typeof value === "object" &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item)]));
  }
  return value;
}
