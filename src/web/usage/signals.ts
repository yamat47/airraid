import { screenOf } from "../../shared/usage";
import type { ClickTarget, UsageEvent } from "./events";

// What a visitor does when a page is not doing what they expect, read off the page as a whole so
// that no screen has to report it: clicks on its controls, clicks in a hurry, clicks that nothing
// answers, and the page saying that something failed. Nothing a user wrote is in a record: a
// control is described by its element and its classes, never by its text or its label.

const CONTROLS =
  "a[href], button, input, select, textarea, summary, label, [role='button'], [role='link'], [role='tab'], [role='menuitem'], [role='option'], [role='switch'], [role='checkbox']";
const AREAS = "dialog, [role='dialog'], [role='menu'], header, nav, main, footer, aside, section";
const FAILURES = "[role='alert'], .notice-error";

// Analytics cuts a value at 100 characters.
const VALUE_LENGTH = 100;

// Three clicks within a second and 30 pixels of the first, as session replay tools count them.
const RAGE_CLICKS = 3;
const RAGE_MILLISECONDS = 1000;
const RAGE_PIXELS = 30;

// How long the page has to answer a click before the click counts as unanswered.
const ANSWER_MILLISECONDS = 1000;

// A page that keeps failing, or a visitor who keeps clicking at nothing, has said it after a few
// times: per load of the page, this many records of each kind but the clicks on a control.
const RECORDS_PER_SIGNAL = 20;

function classesOf(element: Element): string {
  // Not className, which on an SVG element is an object.
  return (element.getAttribute("class") ?? "").slice(0, VALUE_LENGTH);
}

function kindOf(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const type = tag === "input" ? element.getAttribute("type") : null;
  const role = element.getAttribute("role");
  return [tag, type, role].filter((part) => part !== null).join(":");
}

function areaOf(element: Element): string {
  const area = element.closest(AREAS);
  if (area === null) return "";
  const [firstClass] = classesOf(area).split(" ");
  return firstClass === undefined || firstClass === ""
    ? kindOf(area)
    : `${kindOf(area)}.${firstClass}`;
}

// Where a link goes: a screen of the site, or only that it leaves it.
function destinationOf(element: Element): string {
  if (!(element instanceof HTMLAnchorElement)) return "";
  return element.origin === window.location.origin ? screenOf(element.pathname) : "elsewhere";
}

function targetOf(element: Element): ClickTarget {
  return {
    control: element.closest("[data-usage]")?.getAttribute("data-usage") ?? "",
    element: kindOf(element),
    classes: classesOf(element),
    area: areaOf(element),
    destination: destinationOf(element),
  };
}

function hasSelectedText(): boolean {
  return (window.getSelection()?.toString() ?? "") !== "";
}

type Click = { readonly at: number; readonly x: number; readonly y: number };

/**
 * Starts reading the signals off the page and hands each to `record`. Called once per page load.
 */
export function watchSignals(record: (event: UsageEvent) => void): void {
  const recorded = new Map<UsageEvent["name"], number>();
  const recordSome = (event: UsageEvent) => {
    const count = recorded.get(event.name) ?? 0;
    if (count >= RECORDS_PER_SIGNAL) return;
    recorded.set(event.name, count + 1);
    record(event);
  };

  // The clicks of the run that is going on, and whether it was recorded already.
  let run: readonly Click[] = [];
  let isRunRecorded = false;

  // Counts the click into the run and answers whether it started one.
  const startsRun = (event: MouseEvent, target: ClickTarget): boolean => {
    const click = { at: event.timeStamp, x: event.clientX, y: event.clientY };
    const [first] = run;
    const continues =
      first !== undefined &&
      click.at - first.at <= RAGE_MILLISECONDS &&
      Math.hypot(click.x - first.x, click.y - first.y) <= RAGE_PIXELS;
    if (!continues) {
      run = [click];
      isRunRecorded = false;
      return true;
    }
    run = [...run, click];
    // Three clicks on a word select its paragraph, which is no hurry.
    if (run.length >= RAGE_CLICKS && !isRunRecorded && !hasSelectedText()) {
      isRunRecorded = true;
      recordSome({ name: "rage_click", ...target });
    }
    return false;
  };

  // An answer is anything the page does that a visitor would see: its content changes, it
  // scrolls, text gets selected, or it is left. A click on text moves the caret, which changes
  // the selection without selecting anything.
  const recordIfUnanswered = (target: ClickTarget) => {
    const waiting = new AbortController();
    const answered = () => waiting.abort();
    const answeredBySelection = () => {
      if (hasSelectedText()) waiting.abort();
    };
    const changes = new MutationObserver(answered);
    changes.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    const options = { signal: waiting.signal, capture: true, passive: true };
    document.addEventListener("scroll", answered, options);
    document.addEventListener("selectionchange", answeredBySelection, options);
    window.addEventListener("pagehide", answered, options);
    const timer = window.setTimeout(() => {
      waiting.abort();
      recordSome({ name: "dead_click", ...target });
    }, ANSWER_MILLISECONDS);
    waiting.signal.addEventListener("abort", () => {
      changes.disconnect();
      window.clearTimeout(timer);
    });
  };

  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      // The field is the library's. A click on it draws, and what is drawn is the play.
      if (event.target.closest("canvas") !== null) return;

      const control = event.target.closest(CONTROLS);
      const target = targetOf(control ?? event.target);
      const isFirstOfRun = startsRun(event, target);
      if (control !== null) record({ name: "control_click", ...target });
      // The clicks that follow in a hurry are the same question to the page as the first.
      else if (isFirstOfRun) recordIfUnanswered(target);
    },
    { capture: true, passive: true },
  );

  const failures = new MutationObserver((changes) => {
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (!(node instanceof Element)) continue;
        const failure = node.matches(FAILURES) ? node : node.querySelector(FAILURES);
        if (failure === null) continue;
        recordSome({ name: "failure_shown", classes: classesOf(failure), area: areaOf(failure) });
      }
    }
  });
  failures.observe(document.body, { subtree: true, childList: true });
}
