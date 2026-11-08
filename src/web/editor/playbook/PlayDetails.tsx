import { useId } from "react";
import { PLAY_NOTES_MAX_LENGTH, PLAY_TITLE_MAX_LENGTH, type Play } from "../../../shared/api";
import type { PlayChanges } from "./usePlaySaver";

type PlayDetailsProps = {
  readonly play: Play;
  readonly onChange: (playId: string, changes: PlayChanges) => void;
};

// Title and notes of the selected play. The title is also edited in the rail; both end in the same
// change, so the saver sees one play either way.
export function PlayDetails({ play, onChange }: PlayDetailsProps) {
  const titleId = useId();
  const notesId = useId();

  return (
    <aside className="play-details" aria-label="Play details">
      <div className="field">
        <label htmlFor={titleId}>Title</label>
        <input
          id={titleId}
          value={play.title}
          maxLength={PLAY_TITLE_MAX_LENGTH}
          onChange={(event) => onChange(play.id, { title: event.target.value })}
        />
      </div>
      <div className="field field-grow">
        <label htmlFor={notesId}>Notes</label>
        <textarea
          id={notesId}
          value={play.notes}
          maxLength={PLAY_NOTES_MAX_LENGTH}
          placeholder="Assignments, reads, reminders for the players"
          onChange={(event) => onChange(play.id, { notes: event.target.value })}
        />
      </div>
    </aside>
  );
}
