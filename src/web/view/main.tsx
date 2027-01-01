import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tokens.css";
import "../typeface";
import "../tags/tags.css";
import "../published/published.css";
import "./view.css";
import "../look3.css";
import { recordPage, startUsage } from "../usage/usage";
import { ViewPage } from "./ViewPage";

// The monitoring SDK is larger than the page itself, so a phone does not wait for it: it loads beside
// the page, and what the first render throws until then is kept for it.
const earlyErrors: unknown[] = [];
const keepEarlyError = (event: ErrorEvent) => earlyErrors.push(event.error);
window.addEventListener("error", keepEarlyError);
import("../monitoring").then(
  ({ startMonitoring }) => {
    window.removeEventListener("error", keepEarlyError);
    startMonitoring(earlyErrors);
  },
  () => {
    // The page works without it.
  },
);

// One page, so one page view: the plays of the playbook open under a fragment of its address.
startUsage();
recordPage(new URL(window.location.href));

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
