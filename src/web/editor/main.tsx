import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "../tokens.css";
import "./editor.css";
import { Join } from "./pages/Join";
import { Landing } from "./pages/Landing";
import { PlaybookEditor } from "./pages/PlaybookEditor";
import { Playbooks } from "./pages/Playbooks";
import { RequireSession } from "./RequireSession";

const container = document.getElementById("root");
if (container === null) throw new Error("index.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        {/* Outside RequireSession: it has to keep the token through sign-in (see Join). */}
        <Route path="/join/:token" element={<Join />} />
        <Route element={<RequireSession />}>
          <Route path="/playbooks" element={<Playbooks />} />
          <Route path="/playbooks/:id" element={<PlaybookEditor />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
