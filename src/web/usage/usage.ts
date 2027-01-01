import {
  MEASUREMENT_ID,
  needsConsent,
  recordedAddress,
  recordedReferrer,
  type Screen,
  screenOf,
} from "../../shared/usage";
import type { UsageEvent } from "./events";
import { watchSignals } from "./signals";

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

// The cookie that tells one browser from another lasts as long as the records it joins are kept
// in Analytics, 14 months, and not the two years it has by default.
const COOKIE_SECONDS = 14 * 30 * 24 * 60 * 60;

function gtag(..._command: readonly unknown[]): void {
  // gtag.js takes a command only as the arguments object of a call. An array on the queue is a
  // message to Tag Manager's data layer and does nothing here.
  // biome-ignore lint/complexity/noArguments: see above
  window.dataLayer?.push(arguments);
}

// Signals a browser sends for a visitor who asked not to be followed across sites. Global Privacy
// Control is not in TypeScript's description of a browser yet.
function asksNotToBeRecorded(): boolean {
  const hasPrivacyControl =
    "globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true;
  return hasPrivacyControl || navigator.doNotTrack === "1";
}

function mayRecord(): boolean {
  if (MEASUREMENT_ID === "") return false;
  // A load that starts on the operator's pages stays unrecorded where it goes from there.
  if (screenOf(window.location.pathname) === "operator") return false;
  // A browser driven by a program: the Playwright flow against a deployment, a crawler.
  if (navigator.webdriver) return false;
  if (asksNotToBeRecorded()) return false;
  return !needsConsent(Intl.DateTimeFormat().resolvedOptions().timeZone);
}

let isRecording = false;
// The page of the last page view, which is the one the next page was come to from. The path is
// kept to tell two playbooks apart, which are one address in the records.
let recordedPage: {
  readonly pathname: string;
  readonly address: string;
  readonly screen: Screen;
} | null = null;
let identifiedUserId: string | null = null;
// What happened before the first page view, which an entry holds back until it knows who is
// signed in: the top of the landing page is in view from the first render.
const heldBack: UsageEvent[] = [];

// What stands in every record for the page it was made on. Analytics would otherwise read the
// address and the title from the browser, and they hold the token of a link and the title of a
// playbook.
function pageOf(url: URL): {
  readonly screen: Screen;
  readonly page_location: string;
  readonly page_title: string;
} {
  const screen = screenOf(url.pathname);
  return { screen, page_location: recordedAddress(url), page_title: screen };
}

/**
 * Loads Google Analytics and starts recording how the page is used ("Usage records" in
 * docs/design.md), unless nothing is recorded for this visitor. An entry calls it once, before
 * its first page.
 */
export function startUsage(): void {
  if (isRecording || !mayRecord()) return;
  isRecording = true;

  window.dataLayer = window.dataLayer ?? [];
  const { page_location, page_title } = pageOf(new URL(window.location.href));
  const settings = {
    // The page view is sent by recordPage, for a page of the router as for the first one.
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    // On this host alone. The default is the widest domain the cookie can be set on, which is
    // the one the owner's other sites are under.
    cookie_domain: "none",
    cookie_expires: COOKIE_SECONDS,
  };
  // Everything is set before "js", and that order is what keeps the address of a link in the
  // page. The tag of a real stream starts by itself when it loads and passes over the "config"
  // of the page: with these given to "config", or set after "js", it sent a page view with the
  // browser's address and put the cookie on the wider domain. What is set here stands in every
  // record that follows, the ones Analytics makes by itself included (the start of a session,
  // the time a page was looked at).
  gtag("set", {
    ...settings,
    page_location,
    page_title,
    page_referrer: recordedReferrer(document.referrer, window.location.origin),
  });
  gtag("js", new Date());
  // For a tag that does read it. Without the page's address: a value given to "config" would
  // win over the ones each later page sets.
  gtag("config", MEASUREMENT_ID, settings);

  const tag = document.createElement("script");
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(MEASUREMENT_ID)}`;
  document.head.append(tag);

  watchSignals(recordUsage);
}

/** Records that the page at this address is being looked at. */
export function recordPage(url: URL): void {
  if (!isRecording) return;
  const { screen, page_location, page_title } = pageOf(url);
  // The same page again: a query or a fragment that changed, an effect that ran twice.
  if (recordedPage?.pathname === url.pathname) return;
  const cameFrom = recordedPage;
  recordedPage = { pathname: url.pathname, address: page_location, screen };
  // Nothing of the operator's pages is recorded, not as the page before the next one either.
  // The first page keeps the referrer the browser gave, set in startUsage.
  if (screen !== "operator") {
    if (cameFrom !== null) {
      const page_referrer = cameFrom.screen === "operator" ? "" : cameFrom.address;
      gtag("set", { page_location, page_title, page_referrer });
    }
    gtag("event", "page_view", { screen, page_location, page_title });
  }
  for (const event of heldBack.splice(0)) recordUsage(event);
}

/**
 * Records something that happened on the page: the one of the last page view, which is the one on
 * the screen. The address changes a moment before the router shows the next page.
 */
export function recordUsage(event: UsageEvent): void {
  if (!isRecording) return;
  if (recordedPage === null) {
    heldBack.push(event);
    return;
  }
  if (recordedPage.screen === "operator") return;
  const { screen, address } = recordedPage;
  const { name, ...values } = event;
  gtag("event", name, { ...values, screen, page_location: address, page_title: screen });
}

/**
 * For a chain of promises: records the event once the step before it has succeeded, and passes
 * its answer on.
 */
export function thenRecord(event: UsageEvent): <Answer>(answer: Answer) => Answer {
  return (answer) => {
    recordUsage(event);
    return answer;
  };
}

/**
 * Tells the records of a signed-in user apart by the internal id of the account, which says
 * nothing about them to anyone without the database. Null once nobody is signed in.
 */
export function identifyUser(userId: string | null): void {
  // Analytics asks for no value at all, not null, until somebody has signed in.
  if (!isRecording || userId === identifiedUserId) return;
  identifiedUserId = userId;
  gtag("set", { user_id: userId });
}
