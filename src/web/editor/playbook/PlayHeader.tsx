import { PLAY_TITLE_MAX_LENGTH, type Play } from "../../../shared/api";
import { EyeIcon, EyeOffIcon, TrashIcon } from "../ui/icons";
import type { PlayChanges } from "./usePlaySaver";

type PlayHeaderProps = {
  readonly play: Play;
  readonly onChange: (playId: string, changes: PlayChanges) => void;
  readonly onHiddenChange: (playId: string, hidden: boolean) => void;
  readonly onDelete: (playId: string) => void;
};

// The open play, above its diagram: the title, typed in place, and what can be done to the play.
// The title is a field at all times rather than a text with a rename button, so that naming a play
// is typing into its name.
export function PlayHeader({ play, onChange, onHiddenChange, onDelete }: PlayHeaderProps) {
  return (
    <div className="play-header">
      <input
        className="play-title"
        aria-label="Play title"
        value={play.title}
        maxLength={PLAY_TITLE_MAX_LENGTH}
        placeholder="Untitled play"
        onChange={(event) => onChange(play.id, { title: event.target.value })}
      />
      <div className="play-actions">
        {play.hidden && <span className="play-hidden-note">Hidden from players</span>}
        <button
          type="button"
          className="icon-button"
          aria-label="Hidden"
          aria-pressed={play.hidden}
          title={
            play.hidden
              ? "Hidden: left out of what is published and printed"
              : "Hide from what is published and printed"
          }
          onClick={() => onHiddenChange(play.id, !play.hidden)}
        >
          {play.hidden ? <EyeOffIcon /> : <EyeIcon />}
        </button>
        <button
          type="button"
          className="icon-button icon-button-danger"
          aria-label="Delete play"
          title="Delete"
          onClick={() => onDelete(play.id)}
        >
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}
