import { captureException } from "@sentry/browser";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, createRoutesFromElements, Navigate, Route } from "react-router";
import { RouterProvider } from "react-router/dom";
import "../tokens.css";
import "../typeface";
import "../tags/tags.css";
import "../published/published.css";
import "../editor/editor.css";
import "../look3.css";
import { PlaybookPrint } from "../editor/pages/PlaybookPrint";
import { PlaybookView } from "../editor/pages/PlaybookView";
import { RecordedPages } from "../editor/RecordedPages";
import { startMonitoring } from "../monitoring";
import { PageLoading } from "../PageLoading";
import { startUsage } from "../usage/usage";
import { SampleFailed, SampleFrame } from "./SampleFrame";
import { startSample } from "./startSample";

startMonitoring();
startUsage();

// The sample is under way before the first render, and the page waits for it under Suspense. A
// failure is thrown where the page reads it and reported there; here it only must not go
// unhandled.
startSample().catch(() => {});

// Edit is a chunk of its own, fetched when it is opened: a visitor who only reads, on a phone as
// likely as not, carries none of it.
const PlaybookEditor = lazy(() =>
  import("../editor/pages/PlaybookEditor").then((module) => ({ default: module.PlaybookEditor })),
);

const container = document.getElementById("root");
if (container === null) throw new Error("sample.html has no #root element");

// The Worker serves this entry for /sample and every path under it. The pages are the
// application's own View, Edit and print layout, in the place the frame makes of the sample
// (SampleFrame). A data router, as in the editor's entry: Edit holds a navigation back until the
// last edits are saved, and the sample lives in the page's memory, so its pages change without a
// load, and a load starts it over.
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RecordedPages />}>
      <Route
        element={
          <Suspense fallback={<PageLoading />}>
            <SampleFrame />
          </Suspense>
        }
        errorElement={<SampleFailed />}
      >
        <Route path="/sample" element={<PlaybookView />} />
        <Route path="/sample/edit" element={<PlaybookEditor />} />
        <Route path="/sample/print" element={<PlaybookPrint />} />
        <Route path="*" element={<Navigate to="/sample" replace />} />
      </Route>
    </Route>,
  ),
);

createRoot(container).render(
  <StrictMode>
    <RouterProvider router={router} onError={(error) => captureException(error)} />
  </StrictMode>,
);
