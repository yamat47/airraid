// What a page may tell Google Analytics about where it is ("Usage records" in docs/design.md): the
// property the records go to, the screens, and what is recorded in place of an address.

// The stream the records go to. It can only receive, and the browser bundle carries it, so it is
// no secret. While it is empty nothing is recorded and the tag is not loaded.
const PRODUCTION_MEASUREMENT_ID: string = "G-M7BP7ZPFVB";

// Vite replaces the condition: the dev server and the tests record nothing.
export const MEASUREMENT_ID = import.meta.env.PROD ? PRODUCTION_MEASUREMENT_ID : "";

// Every screen with the address that is recorded for it. A segment in brackets stands for any one
// segment: the id of a playbook, which says nothing to a reader of the records, and the token of
// a link, which opens the playbook or a play of it to whoever holds it.
const SCREENS = [
  ["landing", "/"],
  ["privacy", "/privacy"],
  ["terms", "/terms"],
  ["join", "/join/[token]"],
  ["playbooks", "/playbooks"],
  ["playbook_view", "/playbooks/[id]"],
  ["playbook_edit", "/playbooks/[id]/edit"],
  ["playbook_print", "/playbooks/[id]/print"],
  ["settings", "/profile"],
  ["delete_account", "/profile/delete"],
  ["shared_view", "/v/[token]"],
  ["shared_print", "/v/[token]/print"],
  ["shared_play", "/p/[token]"],
  ["sample_view", "/sample"],
  ["sample_edit", "/sample/edit"],
  ["sample_print", "/sample/print"],
] as const;

// The operator's pages have routes of their own under the one address, and nothing is recorded on
// them.
const OPERATOR_SCREEN = ["operator", "/admin"] as const;

// An address that is none of the others, so a route added later sends nothing of its address
// until it is named above.
const UNKNOWN_SCREEN = ["unknown", "/[unknown]"] as const;

type RecordedScreen = (typeof SCREENS)[number] | typeof OPERATOR_SCREEN | typeof UNKNOWN_SCREEN;

export type Screen = RecordedScreen[0];

function segmentsOf(path: string): readonly string[] {
  return path.split("/").filter((segment) => segment !== "");
}

function isOfPattern(segments: readonly string[], pattern: string): boolean {
  const expected = segmentsOf(pattern);
  return (
    segments.length === expected.length &&
    expected.every((segment, index) => segment.startsWith("[") || segment === segments[index])
  );
}

function recordedScreen(pathname: string): RecordedScreen {
  const segments = segmentsOf(pathname);
  if (segments[0] === "admin") return OPERATOR_SCREEN;
  return SCREENS.find(([, address]) => isOfPattern(segments, address)) ?? UNKNOWN_SCREEN;
}

/** The screen an address of the site shows. */
export function screenOf(pathname: string): Screen {
  return recordedScreen(pathname)[0];
}

// What a link to the site says about the campaign it belongs to, which is how Analytics tells one
// source of visitors from another: the utm parameters, and the ids Google's own ads add to a click.
const CLICK_IDS: readonly string[] = ["gclid", "gbraid", "wbraid", "dclid"];

function isOfCampaign(parameter: string): boolean {
  return parameter.startsWith("utm_") || CLICK_IDS.includes(parameter);
}

/**
 * What is recorded as the address of a page of the site: the address of its screen, and of the
 * query only what names a campaign. The fragment is left out.
 */
export function recordedAddress(url: URL): string {
  const campaign = new URLSearchParams(
    [...url.searchParams].filter(([parameter]) => isOfCampaign(parameter)),
  ).toString();
  const [, address] = recordedScreen(url.pathname);
  return `${url.origin}${address}${campaign === "" ? "" : `?${campaign}`}`;
}

/**
 * What is recorded as the page a visitor came from. Another site's address is kept, since it is
 * the source of the visit. A page of this site is recorded as its screen: the browser gives the
 * whole address of one, the token of a link included.
 */
export function recordedReferrer(referrer: string, origin: string): string {
  // Not URL.canParse: the view page is opened on phones older than it.
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return "";
  }
  return url.origin === origin ? recordedAddress(url) : referrer;
}

// The members of the European Economic Area that keep a time zone outside "Europe/", and the
// parts of France, Portugal, and Spain that are in the Union and lie elsewhere.
const CONSENT_TIME_ZONES_OUTSIDE_EUROPE: readonly string[] = [
  "Atlantic/Reykjavik",
  "Atlantic/Canary",
  "Atlantic/Madeira",
  "Atlantic/Azores",
  "Arctic/Longyearbyen",
  "Asia/Nicosia",
  "Asia/Famagusta",
  "America/Guadeloupe",
  "America/Martinique",
  "America/Cayenne",
  "America/Marigot",
  "Indian/Reunion",
  "Indian/Mayotte",
];

/**
 * Whether a browser with this time zone is taken to be where an analytics cookie needs consent
 * first: the European Economic Area, the United Kingdom, and Switzerland. AirRaid asks nobody, so
 * nothing is recorded there. All of "Europe/" counts, which is more than those countries, and so
 * does a browser that names no place (UTC, which the ones that hide their time zone report).
 */
export function needsConsent(timeZone: string | undefined): boolean {
  if (timeZone === undefined || timeZone === "UTC" || timeZone.startsWith("Etc/")) return true;
  return timeZone.startsWith("Europe/") || CONSENT_TIME_ZONES_OUTSIDE_EUROPE.includes(timeZone);
}
