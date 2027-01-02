import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { TagChip } from "../tags/TagChip";
import { recordUsage } from "../usage/usage";
import { EnlargedDiagram } from "./EnlargedDiagram";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { Notes } from "./Notes";
import type { NumberedItem, PlayNavigation, PublishedLinks } from "./types";

type PlayScreenProps = {
  /** The plays to move among: all of them, or the ones the overview's filter showed. */
  readonly items: readonly NumberedItem[];
  readonly index: number;
  readonly links: PublishedLinks;
  readonly navigation: PlayNavigation;
  /** The level of the play's title: the page's first heading, or the one under the page's own. */
  readonly titleLevel: "h1" | "h2";
  /** A control of the page's own at the end of the bar. */
  readonly action?: ReactNode;
  /**
   * What the page puts over the play in place of the play's own title and tags: the page's own
   * way of naming the play, and a bar of its own over the diagram and the note. The view page has
   * none, and the play is headed by its title beside the note.
   */
  readonly head?: ReactNode;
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

function subscribeToZoom(listener: () => void): () => void {
  window.visualViewport?.addEventListener("resize", listener);
  return () => window.visualViewport?.removeEventListener("resize", listener);
}

// A pinch leaves the scale a hair off 1 when the fingers come back together.
function readIsZoomedIn(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

// One play: the diagram with the note under it, or beside it on a wide screen. The previous and
// next play are a swipe, the arrow keys, or the buttons away; the page's navigation decides what
// back does.
export function PlayScreen({
  items,
  index,
  links,
  navigation,
  titleLevel: Title,
  action,
  head,
  onImageError,
}: PlayScreenProps) {
  const { move: moveToPlay, close: closePlay } = navigation;
  const screenRef = useRef<HTMLElement>(null);
  const shown = items[index];
  const item = shown?.item;
  const previous = items[index - 1]?.item;
  const next = items[index + 1]?.item;
  const pointerStartRef = useRef<PointerStart | null>(null);
  // Pinched in, the viewer is looking at a part of the diagram: the browser pans in every
  // direction (published.css) and a sideways move is not a swipe.
  const isZoomedIn = useSyncExternalStore(subscribeToZoom, readIsZoomedIn);
  // The play whose diagram is enlarged over the window. Kept as the play and not as a flag, so
  // another play never opens enlarged.
  const [enlargedPlayId, setEnlargedPlayId] = useState<string | null>(null);
  const isEnlarged = item !== undefined && enlargedPlayId === item.playId;

  // A play is recorded when it comes up, not again while it stays up and the list around it
  // changes (a publish, a play that is gone).
  const playId = item?.playId;
  const position = index + 1;
  const playCount = items.length;
  const recordedPlayIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (playId === undefined || recordedPlayIdRef.current === playId) return;
    recordedPlayIdRef.current = playId;
    recordUsage({ name: "play_opened", position, plays: playCount });
  }, [playId, position, playCount]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // With a modifier the key is the browser's or the selection's: Shift with an arrow extends
      // a selection in the note.
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Over the enlarged diagram Escape puts the diagram away, and the play stays.
      if (isEnlarged) return;
      // A key pressed elsewhere on the page belongs there: the user's View has a header with
      // fields, menus and a dialog above this screen, and an arrow in a title being renamed or the
      // Escape that closes a menu must not move or close the play.
      const { target } = event;
      const isElsewhere =
        target instanceof Node &&
        target !== document.body &&
        screenRef.current?.contains(target) !== true;
      if (isElsewhere) return;
      if (event.key === "ArrowLeft" && previous !== undefined) moveToPlay(previous.playId);
      if (event.key === "ArrowRight" && next !== undefined) moveToPlay(next.playId);
      // A key held down repeats: the Escape that put the enlarged diagram away must not go on to
      // close the play.
      if (event.key === "Escape" && !event.repeat) closePlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previous, next, moveToPlay, closePlay, isEnlarged]);

  // The plays one swipe away are fetched while this one is read, so the swipe shows a diagram and
  // not an empty frame. The Worker answers images as immutable, so each is downloaded once.
  const previousUrl = previous === undefined ? null : links.imageUrl(previous);
  const nextUrl = next === undefined ? null : links.imageUrl(next);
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

  if (shown === undefined || item === undefined) return null;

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
    const target = dx < 0 ? next : previous;
    if (target !== undefined) moveToPlay(target.playId);
  };

  return (
    <main className="play" ref={screenRef}>
      <nav className="play-bar" aria-label="Playbook">
        <button type="button" className="play-back" onClick={closePlay}>
          <ChevronLeftIcon />
          All plays
        </button>
        {action !== undefined && action !== null && action !== false && (
          <span className="play-bar-actions">{action}</span>
        )}
      </nav>
      {/* Previous and next change the play, so they stand with the way back and the place among
          the plays, and not in the play's own title and note. */}
      <nav className="play-nav" aria-label="Previous and next play">
        <button
          type="button"
          className="play-nav-button"
          disabled={previous === undefined}
          onClick={() => previous !== undefined && moveToPlay(previous.playId)}
        >
          <ChevronLeftIcon />
          <span className="play-nav-word">Previous</span>
        </button>
        <span className="play-position">
          {index + 1} of {items.length}
        </span>
        <button
          type="button"
          className="play-nav-button"
          disabled={next === undefined}
          onClick={() => next !== undefined && moveToPlay(next.playId)}
        >
          <span className="play-nav-word">Next</span>
          <ChevronRightIcon />
        </button>
      </nav>
      {head !== undefined && <div className="play-over">{head}</div>}
      <article
        className={isZoomedIn ? "play-body play-body-zoomed" : "play-body"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
        }}
      >
        <div className="play-stage">
          <button
            type="button"
            className="play-stage-enlarge"
            onClick={() => setEnlargedPlayId(item.playId)}
          >
            {/* Keyed by the play: an image given a new src keeps showing the old picture until
                the new one has arrived, which would put the previous diagram under this title. */}
            <img
              key={item.playId}
              src={links.imageUrl(item)}
              alt={`Diagram of ${item.title}`}
              onError={onImageError}
            />
            <span className="play-stage-enlarge-mark">
              <EnlargeIcon />
              <span className="visually-hidden">Enlarge</span>
            </span>
          </button>
        </div>
        <div className="play-side">
          <div className="play-text">
            {head === undefined && (
              <>
                <Title className="play-text-title">
                  <span className="play-number">{shown.number}</span>
                  {item.title}
                </Title>
                {item.tags.length > 0 && (
                  <p className="play-text-tags">
                    {item.tags.map((tag) => (
                      <TagChip key={tag.name} tag={tag} />
                    ))}
                  </p>
                )}
              </>
            )}
            {item.notes.trim() === "" ? (
              <p className="play-text-notes play-text-notes-empty">No notes for this play.</p>
            ) : (
              <Notes className="play-text-notes" text={item.notes} />
            )}
          </div>
        </div>
      </article>
      {isEnlarged && (
        <EnlargedDiagram
          src={links.imageUrl(item)}
          title={item.title}
          onClose={() => setEnlargedPlayId(null)}
        />
      )}
    </main>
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
