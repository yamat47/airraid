import { useId, useState } from "react";
import { type Person, PLAY_NOTES_MAX_LENGTH, type Play } from "../../../shared/api";
import { formatPublishedAt } from "../../published/format";
import { useProfile } from "../profile/ProfileContext";
import { NotesBelowIcon, NotesBesideIcon } from "../ui/icons";
import type { PlayChanges } from "./useSaver";

type PlayNotesProps = {
  readonly play: Play;
  /** The coaches the plays named when the playbook was loaded, by id. */
  readonly people: Readonly<Record<string, Person>>;
  readonly onChange: (playId: string, changes: PlayChanges) => void;
};

type NotesPlace = "beside" | "below";

const NOTES_PLACE_KEY = "airraid:notes-place";

// Where the coach last put the notes. It is kept in the browser and not with the account or the
// playbook: it answers to the size of this screen. A browser that refuses the storage keeps the
// choice for the visit.
function readNotesPlace(): NotesPlace {
  try {
    return window.localStorage.getItem(NOTES_PLACE_KEY) === "below" ? "below" : "beside";
  } catch {
    return "beside";
  }
}

function storeNotesPlace(place: NotesPlace): void {
  try {
    window.localStorage.setItem(NOTES_PLACE_KEY, place);
  } catch {
    // The state still holds it.
  }
}

// The notes of the open play, where a coach writes what each position does. They stand beside the
// diagram or under it and the two buttons choose. The choice moves the field and changes nothing
// about what can be done: the diagram and the notes are both edited in either place.
export function PlayNotes({ play, people, onChange }: PlayNotesProps) {
  const notesId = useId();
  const { profile } = useProfile();
  const [place, setPlace] = useState<NotesPlace>(readNotesPlace);
  // A coach who saved after the page was loaded is not among the people it was loaded with, and
  // the account of the one who saved may be gone: the date stands without a name then.
  const savedBy = play.updatedBy === profile.id ? "you" : people[play.updatedBy ?? ""]?.name;

  const choose = (next: NotesPlace) => {
    setPlace(next);
    storeNotesPlace(next);
  };

  return (
    <div className="play-notes field" data-place={place}>
      <div className="play-notes-head">
        <label className="field-label" htmlFor={notesId}>
          Notes
        </label>
        <fieldset className="play-notes-place">
          <legend className="visually-hidden">Where the notes are</legend>
          <button
            type="button"
            className="icon-button play-notes-place-button"
            aria-label="Notes under the diagram"
            aria-pressed={place === "below"}
            title="Notes under the diagram"
            onClick={() => choose("below")}
          >
            <NotesBelowIcon />
          </button>
          <button
            type="button"
            className="icon-button play-notes-place-button"
            aria-label="Notes beside the diagram"
            aria-pressed={place === "beside"}
            title="Notes beside the diagram"
            onClick={() => choose("beside")}
          >
            <NotesBesideIcon />
          </button>
        </fieldset>
      </div>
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
