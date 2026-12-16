import { useSyncExternalStore } from "react";

// The open play lives in the URL hash (/v/<token>#<play id>), so the back button and a copied URL
// land on the same play. Opening a play from the overview pushes a history entry; moving to the
// previous or next play replaces it, so that back from any play returns to the overview rather
// than retracing every swipe. replaceState fires no hashchange, so the store notifies by hand.

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("hashchange", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("hashchange", listener);
  };
}

function readPlayId(): string | null {
  const hash = window.location.hash.slice(1);
  if (hash === "") return null;
  // A hash that is not valid percent-encoding is nobody's play id: the page shows the overview
  // rather than failing to render.
  try {
    return decodeURIComponent(hash);
  } catch {
    return null;
  }
}

function withoutHash(): string {
  return window.location.pathname + window.location.search;
}

// The entry an open from the overview pushed, so that closing can go back to the overview's entry
// instead of pushing a third one.
const OPENED_STATE = { openedFromOverview: true };

// history.state is whatever the entry was given, by this page or by anything else, so it is read as
// unknown fields rather than trusted to have a shape.
function readHistoryState(): Readonly<Record<string, unknown>> {
  const state: unknown = window.history.state;
  return typeof state === "object" && state !== null ? { ...state } : {};
}

function wasOpenedFromOverview(): boolean {
  return readHistoryState()["openedFromOverview"] === true;
}

// The overview is not on the page while a play is open, so the browser cannot bring its scroll
// position back and would only fight the page over it.
window.history.scrollRestoration = "manual";

/**
 * How far the overview was scrolled when a play was opened from this history entry, 0 for an entry
 * that never opened one. It is kept in the entry itself, so back and forward each find their own.
 */
export function readOverviewScrollY(): number {
  const scrollY = readHistoryState()["overviewScrollY"];
  return typeof scrollY === "number" ? scrollY : 0;
}

/** The play id in the hash, or null on the overview. */
export function useOpenPlayId(): string | null {
  return useSyncExternalStore(subscribe, readPlayId);
}

export function openPlay(playId: string): void {
  window.history.replaceState({ overviewScrollY: window.scrollY }, "");
  window.history.pushState(OPENED_STATE, "", `#${encodeURIComponent(playId)}`);
  notify();
}

export function moveToPlay(playId: string): void {
  window.history.replaceState(window.history.state, "", `#${encodeURIComponent(playId)}`);
  notify();
}

export function closePlay(): void {
  if (wasOpenedFromOverview()) {
    window.history.back();
    return;
  }
  window.history.replaceState(null, "", withoutHash());
  notify();
}
