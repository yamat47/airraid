import { type ReactNode, useEffect, useRef } from "react";
import { recordUsage } from "../usage/usage";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { PlayBody } from "./PlayBody";
import { PlayName } from "./PlayName";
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
  readonly onImageError: () => void;
};

// One published play: its name over the diagram and the note (PlayBody). The previous and next
// play are a swipe, the arrow keys, or the buttons away; the page's navigation decides what back
// does.
export function PlayScreen({
  items,
  index,
  links,
  navigation,
  titleLevel,
  action,
  onImageError,
}: PlayScreenProps) {
  const { move: moveToPlay, close: closePlay } = navigation;
  const screenRef = useRef<HTMLElement>(null);
  const shown = items[index];
  const item = shown?.item;
  const previous = items[index - 1]?.item;
  const next = items[index + 1]?.item;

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

  const toPrevious = previous === undefined ? undefined : () => moveToPlay(previous.playId);
  const toNext = next === undefined ? undefined : () => moveToPlay(next.playId);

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
          disabled={toPrevious === undefined}
          onClick={toPrevious}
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
          disabled={toNext === undefined}
          onClick={toNext}
        >
          <span className="play-nav-word">Next</span>
          <ChevronRightIcon />
        </button>
      </nav>
      {/* The play's name is over the diagram and the note: it is what they are of. */}
      <div className="play-over">
        <PlayName number={shown.number} title={item.title} tags={item.tags} level={titleLevel} />
      </div>
      <PlayBody
        playId={item.playId}
        title={item.title}
        notes={item.notes}
        imageUrl={links.imageUrl(item)}
        onPrevious={toPrevious}
        onNext={toNext}
        onClose={closePlay}
        keyScope={screenRef}
        onImageError={onImageError}
      />
    </main>
  );
}
