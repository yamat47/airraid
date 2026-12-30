import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import "../tokens.css";
import "../tags/tags.css";
import "../published/published.css";
import "./editor.css";
import { startMonitoring } from "../monitoring";
import { DeleteAccount } from "./pages/DeleteAccount";
import { Join } from "./pages/Join";
import { Landing } from "./pages/Landing";
import { NotFound } from "./pages/NotFound";
import { PlaybookEditor } from "./pages/PlaybookEditor";
import { PlaybookPrint } from "./pages/PlaybookPrint";
import { Playbooks } from "./pages/Playbooks";
import { PlaybookView } from "./pages/PlaybookView";
import { Privacy } from "./pages/Privacy";
import { Profile } from "./pages/Profile";
import { Terms } from "./pages/Terms";
import { ProfileGate } from "./profile/ProfileGate";
import { RequireSession } from "./RequireSession";

startMonitoring();

// The parts page shows every part in each of its states, for work on the stylesheets. It exists in
// development only: a build drops the import together with the condition.
const Parts = import.meta.env.DEV
  ? lazy(() => import("./pages/Parts").then((module) => ({ default: module.Parts })))
  : null;

// The operator's pages are a chunk of their own, fetched when /admin is opened: a coach's browser
// carries none of it.
const Admin = lazy(() => import("./admin/Admin").then((module) => ({ default: module.Admin })));

const container = document.getElementById("root");
if (container === null) throw new Error("index.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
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
            <Route path="/playbooks/:id" element={<PlaybookView />} />
            <Route path="/playbooks/:id/edit" element={<PlaybookEditor />} />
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
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
