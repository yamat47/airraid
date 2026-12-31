import { captureException } from "@sentry/browser";
import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
} from "react-router";
import { RouterProvider } from "react-router/dom";
import "../tokens.css";
import "../typeface";
import "../tags/tags.css";
import "../published/published.css";
import "../view/view.css";
import "./sample.css";
import { startMonitoring } from "../monitoring";
import { PageLoading } from "../PageLoading";
import { SampleFailed, SamplePage } from "./SamplePage";
import { startSample } from "./startSample";

startMonitoring();

// The sample is under way before the first render, and the page waits for it under Suspense. A
// failure is thrown where the page reads it and reported there; here it only must not go
// unhandled.
startSample().catch(() => {});

const container = document.getElementById("root");
if (container === null) throw new Error("sample.html has no #root element");

// The Worker serves this entry for /sample and every path under it. A router and not the path
// read once, as the view entry does: the sample lives in the page's memory, so its pages change
// without a load, and a load starts it over.
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      element={
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      }
      errorElement={<SampleFailed />}
    >
      <Route path="/sample" element={<SamplePage layout="screen" />} />
      <Route path="/sample/print" element={<SamplePage layout="print" />} />
      <Route path="*" element={<Navigate to="/sample" replace />} />
    </Route>,
  ),
);

createRoot(container).render(
  <StrictMode>
    <RouterProvider router={router} onError={(error) => captureException(error)} />
  </StrictMode>,
);
