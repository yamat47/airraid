import { type KeyboardEvent, useRef, useState } from "react";
import type { Play } from "../../../shared/api";

type PlayRailProps = {
  readonly plays: readonly Play[];
  readonly selectedPlayId: string | null;
  readonly onSelect: (playId: string) => void;
  readonly onAdd: () => void;
  readonly onRename: (playId: string, title: string) => void;
  readonly onMove: (playId: string, direction: -1 | 1) => void;
  readonly onDelete: (playId: string) => void;
};

export function PlayRail({
  plays,
  selectedPlayId,
  onSelect,
  onAdd,
  onRename,
  onMove,
  onDelete,
}: PlayRailProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const commitRename = (play: Play, title: string) => {
    setRenamingId(null);
    const trimmed = title.trim();
    if (trimmed !== "" && trimmed !== play.title) onRename(play.id, trimmed);
  };

  return (
    <nav className="play-rail" aria-label="Plays">
      <div className="play-rail-header">
        <h2>Plays</h2>
        <button type="button" className="button button-small button-primary" onClick={onAdd}>
          Add play
        </button>
      </div>
      {plays.length === 0 && <p className="muted play-rail-empty">No plays yet.</p>}
      <ol className="play-list">
        {plays.map((play, index) => (
          <li
            key={play.id}
            className={play.id === selectedPlayId ? "play-item play-item-selected" : "play-item"}
          >
            {renamingId === play.id ? (
              <RenameField play={play} onCommit={commitRename} />
            ) : (
              <button
                type="button"
                className="play-item-title"
                onClick={() => onSelect(play.id)}
                onDoubleClick={() => setRenamingId(play.id)}
              >
                <span className="play-item-number">{index + 1}</span>
                <span className="play-item-text">{play.title}</span>
              </button>
            )}
            <div className="play-item-actions">
              <button
                type="button"
                className="icon-button"
                aria-label={`Rename ${play.title}`}
                title="Rename"
                onClick={() => setRenamingId(play.id)}
              >
                <RenameIcon />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${play.title} up`}
                title="Move up"
                disabled={index === 0}
                onClick={() => onMove(play.id, -1)}
              >
                <ChevronIcon direction="up" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${play.title} down`}
                title="Move down"
                disabled={index === plays.length - 1}
                onClick={() => onMove(play.id, 1)}
              >
                <ChevronIcon direction="down" />
              </button>
              <button
                type="button"
                className="icon-button icon-button-danger"
                aria-label={`Delete ${play.title}`}
                title="Delete"
                onClick={() => onDelete(play.id)}
              >
                <DeleteIcon />
              </button>
            </div>
          </li>
        ))}
      </ol>
    </nav>
  );
}

type RenameFieldProps = {
  readonly play: Play;
  readonly onCommit: (play: Play, title: string) => void;
};

// Enter and leaving the field commit; Escape keeps the old title. Only the first of them counts:
// some browsers fire blur when the field is removed after Enter or Escape, and that blur must not
// send the typed title after Escape dropped it.
function RenameField({ play, onCommit }: RenameFieldProps) {
  const [title, setTitle] = useState(play.title);
  const isCommittedRef = useRef(false);

  const commit = (nextTitle: string) => {
    if (isCommittedRef.current) return;
    isCommittedRef.current = true;
    onCommit(play, nextTitle);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commit(title);
    if (event.key === "Escape") commit(play.title);
  };

  return (
    <input
      // biome-ignore lint/a11y/noAutofocus: the field replaces the title the user just chose to rename
      autoFocus
      className="play-item-rename"
      aria-label="Play title"
      value={title}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={() => commit(title)}
      onKeyDown={handleKeyDown}
      onFocus={(event) => event.target.select()}
    />
  );
}

function ChevronIcon({ direction }: { readonly direction: "up" | "down" }) {
  const points = direction === "up" ? "4,10 8,6 12,10" : "4,6 8,10 12,6";
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

function RenameIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M11.5 2.5l2 2L5 13H3v-2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M3 4h10M6 4V2.5h4V4M4.5 4l.7 9h5.6l.7-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
