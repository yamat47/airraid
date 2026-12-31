import { DELETED_PLAY_RETENTION_MS, type DeletedPlay } from "../../../shared/api";
import { TrashIcon } from "../ui/icons";

type DeletedPlaysProps = {
  readonly deletedPlays: readonly DeletedPlay[];
  readonly onRestore: (play: DeletedPlay) => void;
  readonly onDeleteForever: (play: DeletedPlay) => void;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// "29 days left", counted up, so a play deleted a minute ago has 30 and one in its last hours has 1.
function describeTimeLeft(play: DeletedPlay, now: number): string {
  const days = Math.max(1, Math.ceil((play.deletedAt + DELETED_PLAY_RETENTION_MS - now) / DAY_MS));
  return days === 1 ? "1 day left" : `${days} days left`;
}

// The deleted plays at the foot of the rail, folded until asked for: the playbook's trash. A play stays here for 30 days
// and can be put back into the playbook, or removed for good before that.
export function DeletedPlays({ deletedPlays, onRestore, onDeleteForever }: DeletedPlaysProps) {
  if (deletedPlays.length === 0) return null;
  const now = Date.now();

  return (
    <details className="deleted-plays">
      <summary>Trash ({deletedPlays.length})</summary>
      <p className="deleted-plays-note muted">Kept for 30 days, then deleted permanently.</p>
      <ul className="deleted-play-list">
        {deletedPlays.map((play) => (
          <li key={play.id} className="deleted-play">
            <span className="deleted-play-title">{play.title}</span>
            <span className="deleted-play-left muted">{describeTimeLeft(play, now)}</span>
            <button
              type="button"
              className="button button-tiny"
              aria-label={`Restore ${play.title}`}
              onClick={() => onRestore(play)}
            >
              Restore
            </button>
            <button
              type="button"
              className="icon-button icon-button-danger"
              aria-label={`Delete ${play.title} permanently`}
              title="Delete permanently"
              onClick={() => onDeleteForever(play)}
            >
              <TrashIcon />
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
