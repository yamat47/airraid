import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "../tokens.css";
import "../tags/tags.css";
import "../published/published.css";
import "./editor.css";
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
import { RequireSession } from "./RequireSession";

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
          <Route path="/playbooks" element={<Playbooks />} />
          <Route path="/playbooks/:id" element={<PlaybookView />} />
          <Route path="/playbooks/:id/edit" element={<PlaybookEditor />} />
          <Route path="/playbooks/:id/print" element={<PlaybookPrint />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
