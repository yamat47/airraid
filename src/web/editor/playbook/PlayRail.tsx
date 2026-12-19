import { useState } from "react";
import { PLAY_TITLE_MAX_LENGTH, type Play } from "../../../shared/api";
import { RenameField, RenameIcon } from "./RenameField";

type PlayRailProps = {
  readonly plays: readonly Play[];
  readonly selectedPlayId: string | null;
  readonly onSelect: (playId: string) => void;
  /** A play is being added: a second click would add a second one. */
  readonly isAdding: boolean;
  readonly onAdd: () => void;
  readonly onRename: (playId: string, title: string) => void;
  readonly onMove: (playId: string, direction: -1 | 1) => void;
  readonly onDelete: (playId: string) => void;
};

export function PlayRail({
  plays,
  selectedPlayId,
  onSelect,
  isAdding,
  onAdd,
  onRename,
  onMove,
  onDelete,
}: PlayRailProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  // The play whose row takes the focus back when its rename field closes on Enter or Escape. The
  // field is removed with the focus in it, which would otherwise fall to the page.
  const [refocusId, setRefocusId] = useState<string | null>(null);

  const commitRename = (play: Play, title: string, via: "key" | "blur") => {
    setRenamingId(null);
    setRefocusId(via === "key" ? play.id : null);
    const trimmed = title.trim();
    if (trimmed !== "" && trimmed !== play.title) onRename(play.id, trimmed);
  };

  return (
    <nav className="play-rail" aria-label="Plays">
      <div className="play-rail-header">
        <h2>Plays</h2>
        <button
          type="button"
          className="button button-small button-primary"
          disabled={isAdding}
          onClick={onAdd}
        >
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
              <RenameField
                className="play-item-rename"
                label="Play title"
                value={play.title}
                maxLength={PLAY_TITLE_MAX_LENGTH}
                onCommit={(title, via) => commitRename(play, title, via)}
              />
            ) : (
              <button
                type="button"
                className="play-item-title"
                // biome-ignore lint/a11y/noAutofocus: the row takes back the focus its rename field held
                autoFocus={play.id === refocusId}
                aria-current={play.id === selectedPlayId ? "true" : undefined}
                onClick={() => onSelect(play.id)}
                onDoubleClick={() => setRenamingId(play.id)}
              >
                <span className="play-item-number">{index + 1}</span>
                <span className="play-item-text">{play.title}</span>
              </button>
            )}
            {play.id === selectedPlayId && (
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
            )}
          </li>
        ))}
      </ol>
    </nav>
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
