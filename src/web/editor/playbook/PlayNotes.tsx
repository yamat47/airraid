import { useId } from "react";
import { type Person, PLAY_NOTES_MAX_LENGTH, type Play } from "../../../shared/api";
import { formatPublishedAt } from "../../published/format";
import { useProfile } from "../profile/ProfileContext";
import type { PlayChanges } from "./useSaver";

type PlayNotesProps = {
  readonly play: Play;
  /** The coaches the plays named when the playbook was loaded, by id. */
  readonly people: Readonly<Record<string, Person>>;
  readonly onChange: (playId: string, changes: PlayChanges) => void;
};

// The notes of the open play, under its diagram, where a player reads them on the view page.
export function PlayNotes({ play, people, onChange }: PlayNotesProps) {
  const notesId = useId();
  const { profile } = useProfile();
  // A coach who saved after the page was loaded is not among the people it was loaded with, and
  // the account of the one who saved may be gone: the date stands without a name then.
  const savedBy = play.updatedBy === profile.id ? "you" : people[play.updatedBy ?? ""]?.name;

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
      <p className="play-saved-by muted">
        Last saved{savedBy !== undefined && ` by ${savedBy}`} on {formatPublishedAt(play.updatedAt)}
      </p>
    </div>
  );
}
