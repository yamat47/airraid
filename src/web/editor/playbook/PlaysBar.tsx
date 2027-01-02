import type { ReactNode } from "react";
import type { Play } from "../../../shared/api";
import { ChevronLeftIcon, ChevronRightIcon, ListIcon } from "../ui/icons";

type PlaysBarProps = {
  /** The plays the list shows, in its order: under a filter, the ones that carry its tags. */
  readonly plays: readonly Play[];
  readonly selectedPlayId: string | null;
  readonly onSelect: (playId: string) => void;
  readonly onShowList: () => void;
  readonly modeSwitch: ReactNode;
};

// What a phone has of the list of plays while a play is open: the way to the list, where the open
// play stands in it, and the plays before and after it. The list itself takes the screen when it
// is asked for, since beside the field it left the field a quarter of the width. On a wider
// screen the list is there and the bar is not (editor.css).
export function PlaysBar({
  plays,
  selectedPlayId,
  onSelect,
  onShowList,
  modeSwitch,
}: PlaysBarProps) {
  const index = plays.findIndex((play) => play.id === selectedPlayId);
  const previous = index > 0 ? plays[index - 1] : undefined;
  const next = index >= 0 ? plays[index + 1] : undefined;

  return (
    <div className="plays-bar">
      <button type="button" className="plays-bar-list" onClick={onShowList}>
        <ListIcon />
        Plays
      </button>
      {modeSwitch}
      {/* Empty with a template open, or a play the filter leaves out: it still holds the arrows
          at the bar's end. */}
      <span className="plays-bar-position">{index >= 0 && `${index + 1} of ${plays.length}`}</span>
      <button
        type="button"
        className="icon-button"
        aria-label="Previous play"
        disabled={previous === undefined}
        onClick={() => previous !== undefined && onSelect(previous.id)}
      >
        <ChevronLeftIcon />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label="Next play"
        disabled={next === undefined}
        onClick={() => next !== undefined && onSelect(next.id)}
      >
        <ChevronRightIcon />
      </button>
    </div>
  );
}
