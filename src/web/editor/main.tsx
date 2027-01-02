import { captureException } from "@sentry/browser";
import { lazy, Suspense } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { createBrowserRouter, createRoutesFromElements, Outlet, Route } from "react-router";
import { RouterProvider } from "react-router/dom";
import "../tokens.css";
import "../typeface";
import "../tags/tags.css";
import "../published/published.css";
import "./editor.css";
import { startMonitoring } from "../monitoring";
import { startUsage } from "../usage/usage";
import { EditorRoot } from "./EditorRoot";
import { DeleteAccount } from "./pages/DeleteAccount";
import { Join } from "./pages/Join";
import { Landing } from "./pages/Landing";
import { NotFound } from "./pages/NotFound";
import { PageError } from "./pages/PageError";
import { PlaybookPage } from "./pages/PlaybookPage";
import { PlaybookPrint } from "./pages/PlaybookPrint";
import { Playbooks } from "./pages/Playbooks";
import { Privacy } from "./pages/Privacy";
import { Profile } from "./pages/Profile";
import { Terms } from "./pages/Terms";
import { ProfileGate } from "./profile/ProfileGate";
import { RecordedPages } from "./RecordedPages";
import { RequireSession } from "./RequireSession";

startMonitoring();
startUsage();

// The parts page shows every part in each of its states, for work on the stylesheets. It exists in
// development only: a build drops the import together with the condition.
const Parts = import.meta.env.DEV
  ? lazy(() => import("./pages/Parts").then((module) => ({ default: module.Parts })))
  : null;

// The operator's pages are a chunk of their own, fetched when /admin is opened: a user's browser
// carries none of it.
const Admin = lazy(() => import("./admin/Admin").then((module) => ({ default: module.Admin })));

const container = document.getElementById("root");
if (container === null) throw new Error("index.html has no #root element");

// A data router, for what the declarative one does not offer: the editor holds a navigation back
// until the last edits are saved (useBlocker in LeaveGuard). No route has a loader; every page
// still fetches for itself. A data router catches what a page throws while it renders, so the
// routes sit under one that says so in the application's own words (PageError), and the error is
// reported from the provider: caught, it no longer reaches the window, where the SDK listens.
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RecordedPages />} errorElement={<PageError />}>
      <Route path="/" element={<Landing />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      {/* Outside RequireSession: it has to keep the token through sign-in (see Join). */}
      <Route path="/join/:token" element={<Join />} />
      <Route element={<RequireSession />}>
        {/* Outside ProfileGate: an account can be deleted without having chosen a user ID. */}
        <Route path="/profile/delete" element={<DeleteAccount />} />
        <Route
          element={
            <ProfileGate>
              <Outlet />
            </ProfileGate>
          }
        >
          <Route path="/playbooks" element={<Playbooks />} />
          {/* One page at both addresses: it stays as it is between View of a play and Edit of it. */}
          <Route path="/playbooks/:id" element={<PlaybookPage />}>
            <Route index />
            <Route path="edit" />
          </Route>
          <Route path="/playbooks/:id/print" element={<PlaybookPrint />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>
      {/* Outside RequireSession: someone who is signed out gets the page of an unknown address,
        like everyone who is not an operator, and not the landing page. */}
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={null}>
            <Admin />
          </Suspense>
        }
      />
      {Parts !== null && (
        <Route
          path="/parts"
          element={
            <Suspense fallback={null}>
              <Parts />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<NotFound />} />
    </Route>,
  ),
);

const page = (
  <EditorRoot>
    <RouterProvider router={router} onError={(error) => captureException(error)} />
  </EditorRoot>
);

// The landing page arrives with its HTML in the root, written at build time (prerender.tsx), and
// React takes those elements over. Every other page, and every page of the dev server, arrives
// with the root empty.
if (container.hasChildNodes()) hydrateRoot(container, page);
else createRoot(container).render(page);
