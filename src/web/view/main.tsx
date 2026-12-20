import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tokens.css";
import "../tags/tags.css";
import "../published/published.css";
import "./view.css";
import { ViewPage } from "./ViewPage";

// The Worker serves this entry for every path under /v/, so the token is the first segment after it
// and "print" after the token selects the print layout. There is no router here: the view page is
// one screen plus the print layout, and a phone should not download React Router for that.
const [, , token = "", page] = window.location.pathname.split("/");

const container = document.getElementById("root");
if (container === null) throw new Error("v.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <ViewPage token={token} layout={page === "print" ? "print" : "screen"} />
  </StrictMode>,
);
