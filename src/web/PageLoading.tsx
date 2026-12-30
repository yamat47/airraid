import { useLayoutEffect, useRef } from "react";
import { useDocumentTitle } from "./useDocumentTitle";

// How long a page waits before the line shows. tokens.css holds the same delay for the first paint.
const APPEARS_AFTER_MS = 400;
// Two lines this close together are one wait: a component stopped waiting and the next one began.
const SAME_WAIT_WITHIN_MS = 100;

// When the wait on the screen began, and when a line was last taken away. They outlive the
// component because one wait passes through several: the session, the profile, then the page.
let waitingSince = 0;
let lastRemovedAt = Number.NEGATIVE_INFINITY;

// What a page shows while the request it cannot draw without is out. The line appears after a
// pause: an answer that comes at once changes the screen once, not twice.
export function PageLoading() {
  // The page that is on its way is not named yet, and the one before it is gone.
  useDocumentTitle(null);
  const lineRef = useRef<HTMLParagraphElement>(null);

  // The pause runs from the start of the wait, not from this line's own arrival. A negative delay
  // starts the fade where it would be by now, so a line that takes over from a visible one is
  // visible from its first frame.
  useLayoutEffect(() => {
    const now = performance.now();
    if (now - lastRemovedAt > SAME_WAIT_WITHIN_MS) waitingSince = now;
    const delay = APPEARS_AFTER_MS - (now - waitingSince);
    lineRef.current?.style.setProperty("animation-delay", `${delay}ms`);
    return () => {
      lastRemovedAt = performance.now();
    };
  }, []);

  return (
    <p ref={lineRef} className="page-loading" role="status">
      Loading…
    </p>
  );
}
