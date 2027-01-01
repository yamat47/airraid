import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tokens.css";
import "../typeface";
import "../tags/tags.css";
import "../published/published.css";
import "./play.css";
import "../look3.css";
import { recordPage, startUsage } from "../usage/usage";
import { PlayPage } from "./PlayPage";

// The monitoring SDK is larger than the page itself, so a phone does not wait for it: it loads beside
// the page, and what the first render throws until then is kept for it, as on the view page.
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

startUsage();
recordPage(new URL(window.location.href));

// The Worker answers this entry for /p/<token>, so the token is the segment after /p. There is no
// router here: the page is one screen.
const [, , token = ""] = window.location.pathname.split("/");

const container = document.getElementById("root");
if (container === null) throw new Error("p.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <PlayPage token={token} />
  </StrictMode>,
);
