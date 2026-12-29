import * as Sentry from "@sentry/browser";
import { DATA_COLLECTION, MONITORING_DSN, redact, TRACES_SAMPLE_RATE } from "../shared/monitoring";

/**
 * Reports the errors and the traces of a page ("Monitoring" in docs/design.md). `earlyErrors` are
 * the ones that were thrown before this module had loaded, for an entry that does not wait for it.
 */
export function startMonitoring(earlyErrors: readonly unknown[] = []) {
  if (MONITORING_DSN === "") return;

  Sentry.init({
    dsn: MONITORING_DSN,
    tracesSampleRate: TRACES_SAMPLE_RATE,
    dataCollection: DATA_COLLECTION,
    integrations: (defaults) => [
      // A session is a report per visit, which nothing here reads.
      ...defaults.filter((integration) => integration.name !== "BrowserSession"),
      Sentry.browserTracingIntegration(),
    ],
    beforeSend: (event) => redact(event),
    beforeSendSpan: (span) => redact(span),
  });
  for (const error of earlyErrors) Sentry.captureException(error);
}
