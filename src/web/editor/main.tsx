import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "../tokens.css";
import "./editor.css";
import { Landing } from "./pages/Landing";
import { Playbooks } from "./pages/Playbooks";
import { RequireSession } from "./RequireSession";

const container = document.getElementById("root");
if (container === null) throw new Error("index.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<RequireSession />}>
          <Route path="/playbooks" element={<Playbooks />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
