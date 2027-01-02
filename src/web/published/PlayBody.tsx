import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { EnlargedDiagram } from "./EnlargedDiagram";
import { Notes } from "./Notes";

type PlayBodyProps = {
  readonly playId: string;
  readonly title: string;
  readonly notes: string;
  /** Where the diagram is read. Null while the page is still drawing it. */
  readonly imageUrl: string | null;
  /** The plays before and after this one, where there is one: a swipe and the arrow keys go there. */
  readonly onPrevious: (() => void) | undefined;
  readonly onNext: (() => void) | undefined;
  /** What Escape does, on a page where the play is closed. */
  readonly onClose?: (() => void) | undefined;
  /**
   * The part of the page whose keys are the play's. A key pressed in another part belongs there:
   * a header with menus and a dialog above the play must not move or close it.
   */
  readonly keyScope: RefObject<HTMLElement | null>;
  readonly onImageError?: (() => void) | undefined;
};

// A horizontal move of this many pixels, clearly more horizontal than vertical, counts as a swipe.
// Shorter moves are taps and scroll adjustments.
const SWIPE_MIN_PX = 48;

// Where a key is the text's or the control's own: an arrow moves the caret in a title, and Escape
// closes a menu.
const KEEPS_ITS_KEYS = "input, textarea, select, [contenteditable], [popover], dialog";

type PointerStart = {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
};

function subscribeToZoom(listener: () => void): () => void {
  window.visualViewport?.addEventListener("resize", listener);
  return () => window.visualViewport?.removeEventListener("resize", listener);
}

// A pinch leaves the scale a hair off 1 when the fingers come back together.
function readIsZoomedIn(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

// What is read of one play: the diagram with the note under it, or beside it on a wide screen.
// The previous and next play are a swipe or the arrow keys away, and a tap on the diagram lays it
// over the window. The view page and View of a play in the editor both read a play here; what
// stands over it (the play's name, a bar) is the page's own.
export function PlayBody({
  playId,
  title,
  notes,
  imageUrl,
  onPrevious,
  onNext,
  onClose,
  keyScope,
  onImageError,
}: PlayBodyProps) {
  const pointerStartRef = useRef<PointerStart | null>(null);
  // Pinched in, the reader is looking at a part of the diagram: the browser pans in every
  // direction (published.css) and a sideways move is not a swipe.
  const isZoomedIn = useSyncExternalStore(subscribeToZoom, readIsZoomedIn);
  // The play whose diagram is enlarged over the window. Kept as the play and not as a flag, so
  // another play never opens enlarged.
  const [enlargedPlayId, setEnlargedPlayId] = useState<string | null>(null);
  const isEnlarged = enlargedPlayId === playId;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // With a modifier the key is the browser's or the selection's: Shift with an arrow extends
      // a selection in the note.
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Over the enlarged diagram Escape puts the diagram away, and the play stays.
      if (isEnlarged) return;
      const { target } = event;
      if (target instanceof Element && target !== document.body) {
        if (keyScope.current?.contains(target) !== true) return;
        if (target.closest(KEEPS_ITS_KEYS) !== null) return;
      }
      if (event.key === "ArrowLeft") onPrevious?.();
      if (event.key === "ArrowRight") onNext?.();
      // A key held down repeats: the Escape that put the enlarged diagram away must not go on to
      // close the play.
      if (event.key === "Escape" && !event.repeat) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPrevious, onNext, onClose, keyScope, isEnlarged]);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // A mouse drag selects the note; the swipe is for fingers and pens.
    if (event.pointerType === "mouse") return;
    // A second finger makes the gesture a pinch, which is the browser's. Without this the finger
    // that came down last decided the swipe, and a spread of two fingers changed the play.
    if (!event.isPrimary) {
      pointerStartRef.current = null;
      return;
    }
    pointerStartRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (start === null || start.pointerId !== event.pointerId || readIsZoomedIn()) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) onNext?.();
    else onPrevious?.();
  };

  return (
    <>
      <article
        className={isZoomedIn ? "play-body play-body-zoomed" : "play-body"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
        }}
      >
        <div className="play-stage">
          {imageUrl === null ? (
            // The room of the default field window, so the note does not jump down when the
            // diagram arrives.
            <div className="play-stage-pending" />
          ) : (
            <button
              type="button"
              className="play-stage-enlarge"
              onClick={() => setEnlargedPlayId(playId)}
            >
              {/* Keyed by the play: an image given a new src keeps showing the old picture until
                  the new one has arrived, which would put the previous diagram under this title. */}
              <img key={playId} src={imageUrl} alt={`Diagram of ${title}`} onError={onImageError} />
              <span className="play-stage-enlarge-mark">
                <EnlargeIcon />
                <span className="visually-hidden">Enlarge</span>
              </span>
            </button>
          )}
        </div>
        <div className="play-side">
          <div className="play-text">
            {notes.trim() === "" ? (
              <p className="play-text-notes play-text-notes-empty">No notes for this play.</p>
            ) : (
              <Notes className="play-text-notes" text={notes} />
            )}
          </div>
        </div>
      </article>
      {isEnlarged && imageUrl !== null && (
        <EnlargedDiagram src={imageUrl} title={title} onClose={() => setEnlargedPlayId(null)} />
      )}
    </>
  );
}

// Four corners pulled apart: the diagram can be had larger. Decoration, named by the text beside it.
function EnlargeIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" />
    </svg>
  );
}
