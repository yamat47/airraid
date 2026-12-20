import { useId } from "react";
import { PLAY_NOTES_MAX_LENGTH, type Play } from "../../../shared/api";
import type { PlayChanges } from "./usePlaySaver";

type PlayNotesProps = {
  readonly play: Play;
  readonly onChange: (playId: string, changes: PlayChanges) => void;
};

// The notes of the open play, under its diagram, where a player reads them on the view page.
export function PlayNotes({ play, onChange }: PlayNotesProps) {
  const notesId = useId();

  return (
    <div className="play-notes field">
      <label htmlFor={notesId}>Notes</label>
      <textarea
        id={notesId}
        value={play.notes}
        maxLength={PLAY_NOTES_MAX_LENGTH}
        placeholder="Assignments, reads, reminders for the players"
        onChange={(event) => onChange(play.id, { notes: event.target.value })}
      />
    </div>
  );
}
