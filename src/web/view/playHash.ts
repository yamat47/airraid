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

function wasOpenedFromOverview(): boolean {
  const state: unknown = window.history.state;
  return (
    typeof state === "object" &&
    state !== null &&
    "openedFromOverview" in state &&
    state.openedFromOverview === true
  );
}

/** The play id in the hash, or null on the overview. */
export function useOpenPlayId(): string | null {
  return useSyncExternalStore(subscribe, readPlayId);
}

export function openPlay(playId: string): void {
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
