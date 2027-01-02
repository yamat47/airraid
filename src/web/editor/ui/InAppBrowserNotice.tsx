import { useState, useSyncExternalStore } from "react";
import { addressForExternalBrowser, detectInAppBrowser } from "../../../shared/in-app-browser";

type CopyState = "idle" | "copied" | "refused";

// A user agent does not change while a page is open.
function subscribeToNothing(): () => void {
  return () => {};
}

function readUserAgent(): string {
  return navigator.userAgent;
}

function readNoUserAgent(): null {
  return null;
}

// Said over "Sign in with Google" when the page is shown inside another app, where Google
// answers the sign-in with an error page of its own that names no way on. The button under it
// stays: the user agent is a guess, and a browser taken for an app's by mistake still signs in.
// Out of LINE there is a way that needs no copying, so LINE gets a link. From any other app the
// address is copied and pasted into the browser.
export function InAppBrowserNotice() {
  // The landing page arrives as HTML written at build time, which knows no browser, and React
  // takes those elements over as they are: the user agent is read once they are taken over.
  const userAgent = useSyncExternalStore(subscribeToNothing, readUserAgent, readNoUserAgent);
  const browser = userAgent === null ? null : detectInAppBrowser(userAgent);
  const [copy, setCopy] = useState<CopyState>("idle");

  if (browser === null) return null;

  const copyAddress = () => {
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => setCopy("copied"))
      .catch(() => setCopy("refused"));
  };

  return (
    <div className="notice notice-warn in-app-notice" role="note">
      <span>
        {browser === "line"
          ? "Google doesn't allow signing in from inside LINE. Open this page in your browser to sign in."
          : "Google doesn't allow signing in from inside this app. Open this page in Safari or Chrome to sign in."}
        {copy === "refused" && " Couldn't copy the link. Copy it from the address bar."}
      </span>
      {browser === "line" ? (
        <a className="button button-small" href={addressForExternalBrowser(window.location.href)}>
          Open in browser
        </a>
      ) : (
        <button type="button" className="button button-small" onClick={copyAddress}>
          {copy === "copied" ? "Copied" : "Copy link"}
        </button>
      )}
    </div>
  );
}
