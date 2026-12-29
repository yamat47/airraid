import type { CloudflareOptions } from "@sentry/cloudflare";
import { DATA_COLLECTION, MONITORING_DSN, redact, TRACES_SAMPLE_RATE } from "../shared/monitoring";

// The options of the SDK that reports the Worker's errors and traces ("Monitoring" in docs/design.md).
export function monitoringOptions(): CloudflareOptions {
  return {
    dsn: MONITORING_DSN,
    tracesSampleRate: TRACES_SAMPLE_RATE,
    dataCollection: DATA_COLLECTION,
    beforeSend: (event) => redact(event),
    beforeSendSpan: (span) => redact(span),
  };
}
