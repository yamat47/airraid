import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tokens.css";
import "./view.css";
import { ViewPage } from "./ViewPage";

// The Worker serves this entry for every path under /v/, so the token is the first segment after it.
// There is no router here: the view page is one screen plus the print layout, and a phone should not
// download React Router for that.
const [, , token = ""] = window.location.pathname.split("/");

const container = document.getElementById("root");
if (container === null) throw new Error("v.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <ViewPage token={token} />
  </StrictMode>,
);
