import { type PointerEvent, useEffect, useRef } from "react";
import type { ViewSnapshotItem } from "../../shared/api";
import { imageUrl } from "./api";
import { closePlay, moveToPlay } from "./playHash";

type PlayScreenProps = {
  readonly token: string;
  readonly items: readonly ViewSnapshotItem[];
  readonly index: number;
  readonly onImageError: () => void;
};

// A horizontal move of this many pixels, clearly more horizontal than vertical, counts as a swipe.
// Shorter moves are taps and scroll adjustments.
const SWIPE_MIN_PX = 48;

type PointerStart = {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
};

// One play, full width, with the note under it. The previous and next play are a swipe, the arrow
// keys, or the buttons away; the hash store decides what back does (playHash.ts).
export function PlayScreen({ token, items, index, onImageError }: PlayScreenProps) {
  const item = items[index];
  const previous = items[index - 1];
  const next = items[index + 1];
  const pointerStartRef = useRef<PointerStart | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowLeft" && previous !== undefined) moveToPlay(previous.playId);
      if (event.key === "ArrowRight" && next !== undefined) moveToPlay(next.playId);
      if (event.key === "Escape") closePlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previous, next]);

  // The plays one swipe away are fetched while this one is read, so the swipe shows a diagram and
  // not an empty frame. The Worker answers images as immutable, so each is downloaded once.
  const previousUrl = previous === undefined ? null : imageUrl(token, previous);
  const nextUrl = next === undefined ? null : imageUrl(token, next);
  useEffect(() => {
    for (const url of [previousUrl, nextUrl]) {
      if (url !== null) new Image().src = url;
    }
  }, [previousUrl, nextUrl]);

  // The play changed: show it from the top, as opening a new page would.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scroll is tied to the play shown, not to a value the effect reads
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [index]);

  if (item === undefined) return null;

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // A mouse drag selects the note; the swipe is for fingers and pens.
    if (event.pointerType === "mouse") return;
    pointerStartRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (start === null || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const target = dx < 0 ? next : previous;
    if (target !== undefined) moveToPlay(target.playId);
  };

  return (
    <main className="play">
      <nav className="play-bar" aria-label="Playbook">
        <button type="button" className="play-back" onClick={closePlay}>
          All plays
        </button>
        <span className="play-position">
          {index + 1} of {items.length}
        </span>
      </nav>
      <article
        className="play-body"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
        }}
      >
        <div className="play-stage">
          <img
            src={imageUrl(token, item)}
            alt={`Diagram of ${item.title}`}
            onError={onImageError}
          />
        </div>
        <div className="play-text">
          <h1>
            <span className="play-number">{index + 1}</span>
            {item.title}
          </h1>
          {item.notes.trim() === "" ? (
            <p className="play-notes play-notes-empty">No notes for this play.</p>
          ) : (
            <p className="play-notes">{item.notes}</p>
          )}
        </div>
      </article>
      <nav className="play-nav" aria-label="Previous and next play">
        <button
          type="button"
          className="view-button play-nav-button"
          disabled={previous === undefined}
          onClick={() => previous !== undefined && moveToPlay(previous.playId)}
        >
          Previous
        </button>
        <button
          type="button"
          className="view-button play-nav-button"
          disabled={next === undefined}
          onClick={() => next !== undefined && moveToPlay(next.playId)}
        >
          Next
        </button>
      </nav>
    </main>
  );
}
