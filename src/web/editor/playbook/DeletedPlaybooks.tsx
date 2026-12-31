import { DELETED_PLAYBOOK_RETENTION_MS, type DeletedPlaybook } from "../../../shared/api";

type DeletedPlaybooksProps = {
  readonly deletedPlaybooks: readonly DeletedPlaybook[];
  readonly onRestore: (playbook: DeletedPlaybook) => void;
  readonly onDeleteForever: (playbook: DeletedPlaybook) => void;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// "29 days left", counted up, as the deleted plays of a playbook say it.
function describeTimeLeft(playbook: DeletedPlaybook, now: number): string {
  const days = Math.max(
    1,
    Math.ceil((playbook.deletedAt + DELETED_PLAYBOOK_RETENTION_MS - now) / DAY_MS),
  );
  return days === 1 ? "1 day left" : `${days} days left`;
}

// The playbooks the user deleted, under the list, folded until asked for: the trash. A playbook stays here
// for 30 days and can be put back as it was, or removed for good before that.
export function DeletedPlaybooks({
  deletedPlaybooks,
  onRestore,
  onDeleteForever,
}: DeletedPlaybooksProps) {
  if (deletedPlaybooks.length === 0) return null;
  const now = Date.now();

  return (
    <details className="deleted-playbooks">
      <summary className="deleted-playbooks-summary">Trash ({deletedPlaybooks.length})</summary>
      <p className="muted">
        Playbooks in the trash are kept for 30 days, then deleted permanently. Until then, only you
        can see them, and their links don't work.
      </p>
      <ul className="playbook-list">
        {deletedPlaybooks.map((playbook) => (
          <li key={playbook.id} className="playbook-item">
            <span className="deleted-playbook">
              <span className="playbook-title">{playbook.title}</span>
              <span className="muted">{describeTimeLeft(playbook, now)}</span>
            </span>
            <button
              type="button"
              className="button button-small"
              aria-label={`Restore ${playbook.title}`}
              onClick={() => onRestore(playbook)}
            >
              Restore
            </button>
            <button
              type="button"
              className="button button-small button-quiet"
              aria-label={`Delete ${playbook.title} permanently`}
              onClick={() => onDeleteForever(playbook)}
            >
              Delete permanently
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
