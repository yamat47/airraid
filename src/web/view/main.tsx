import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tokens.css";
import "../tags/tags.css";
import "../published/published.css";
import "../i18n/language-switch.css";
import "./view.css";
import { LocaleProvider } from "../i18n/LocaleProvider";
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

// The Worker serves this entry for every path under /v/, so the token is the first segment after it
// and "print" after the token selects the print layout. There is no router here: the view page is
// one screen plus the print layout, and a phone should not download React Router for that.
const [, , token = "", page] = window.location.pathname.split("/");

const container = document.getElementById("root");
if (container === null) throw new Error("v.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <LocaleProvider>
      <ViewPage token={token} layout={page === "print" ? "print" : "screen"} />
    </LocaleProvider>
  </StrictMode>,
);
