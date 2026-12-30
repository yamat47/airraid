import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type {
  DeletedPlaybook,
  Playbook,
  PlaybookListItem,
  PlaybookListResponse,
} from "../../../shared/api";
import { isAllowedIn } from "../../../shared/roles";
import { describePlayCount } from "../../published/format";
import { useDocumentTitle } from "../../useDocumentTitle";
import { AppHeader } from "../AppHeader";
import {
  createPlay,
  createPlaybook,
  createTemplate,
  deletePlaybook,
  duplicatePlaybook,
  getPlaybooks,
  removeDeletedPlaybook,
  restorePlaybook,
  setPlayHidden,
} from "../api";
import { CoachesDialog } from "../playbook/CoachesDialog";
import { DeletedPlaybooks } from "../playbook/DeletedPlaybooks";
import { PlaybookSharing } from "../playbook/PlaybookSharing";
import { SAMPLE_PLAYS } from "../starter/plays";
import { STARTER_TEMPLATES } from "../starter/templates";
import { useConfirm } from "../ui/Confirm";
import { FailureNotice } from "../ui/FailureNotice";
import { PlusIcon } from "../ui/icons";

type ListState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | ({ readonly status: "ready" } & PlaybookListResponse);

// What a playbook is called until the coach names it, which the editor asks for first.
const NEW_PLAYBOOK_TITLE = "Untitled playbook";

// The templates a new playbook starts with, one after the other: they are listed in the order
// they were made. A playbook without them is still a playbook, so a failure here stops nothing.
async function addStarterTemplates(playbookId: string): Promise<void> {
  try {
    for (const template of STARTER_TEMPLATES) await createTemplate(playbookId, template);
  } catch {
    // The coach finds an empty list of templates and makes their own.
  }
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export function Playbooks() {
  useDocumentTitle("Playbooks");
  const navigate = useNavigate();
  const [state, setState] = useState<ListState>({ status: "loading" });
  // A request that creates a playbook is out: a second click would create a second one.
  const [isCreating, setIsCreating] = useState(false);
  // The last thing asked for here that was not done.
  const [failure, setFailure] = useState<string | null>(null);
  const confirm = useConfirm();
  // The playbook an editor has the coaches open of. The owner's Share dialog shows them too.
  const [coachesOfId, setCoachesOfId] = useState<string | null>(null);
  // The playbook whose Share dialog is open is in the address, so that another page can link to it.
  const [searchParams, setSearchParams] = useSearchParams();
  const sharedId = searchParams.get("share");
  const shared =
    state.status === "ready"
      ? state.playbooks.find(
          (playbook) =>
            playbook.id === sharedId && isAllowedIn(playbook, playbook.role, "manage-members"),
        )
      : undefined;
  const coachesOf =
    state.status === "ready"
      ? (state.playbooks.find((playbook) => playbook.id === coachesOfId) ?? null)
      : null;

  useEffect(() => {
    const controller = new AbortController();
    getPlaybooks(controller.signal)
      .then((list) => setState({ status: "ready", ...list }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  // The list as the Worker has it now: after a change that moves a playbook in or out of it.
  const reload = () =>
    getPlaybooks()
      .then((list) => setState({ status: "ready", ...list }))
      .catch(() => setState({ status: "error" }));

  // Opens a playbook that was created a moment ago in Edit, with its title as a field.
  const openNew = (created: Promise<{ readonly playbook: Playbook }>, failureMessage: string) => {
    setFailure(null);
    setIsCreating(true);
    created
      .then(({ playbook }) =>
        navigate(`/playbooks/${playbook.id}/edit`, { state: { isNew: true } }),
      )
      .catch(() => {
        setIsCreating(false);
        setFailure(failureMessage);
      });
  };

  // The playbook exists before it has a name: it is created as it is and opened, and its title is
  // the first thing the editor offers to type.
  const addPlaybook = () => {
    openNew(
      createPlaybook({ title: NEW_PLAYBOOK_TITLE }).then(async (created) => {
        await addStarterTemplates(created.playbook.id);
        return created;
      }),
      "The playbook could not be created. Try again.",
    );
  };

  // A playbook to try the editor on: the coach owns it like any other and changes or deletes it
  // freely. The plays go in one after the other, since the Worker puts each after the last one.
  const addSamplePlaybook = async () => {
    setFailure(null);
    setIsCreating(true);
    let playbookId: string | undefined;
    try {
      const { playbook } = await createPlaybook({ title: "Sample playbook" });
      playbookId = playbook.id;
      await addStarterTemplates(playbook.id);
      for (const { title, notes, data, hidden } of SAMPLE_PLAYS) {
        const { play } = await createPlay(playbook.id, { title, notes, data });
        // A play is created shown, and hiding it is a request of its own.
        if (hidden) await setPlayHidden(play.id, { hidden: true });
      }
      await navigate(`/playbooks/${playbook.id}/edit`);
    } catch {
      // A playbook with some of the plays is not the sample: it is taken away again, for good and
      // not into the deleted playbooks, and the list is read again in case that failed too.
      if (playbookId !== undefined) {
        const id = playbookId;
        await deletePlaybook(id)
          .then(() => removeDeletedPlaybook(id))
          .catch(() => {});
      }
      await reload();
      setIsCreating(false);
      setFailure("The sample playbook could not be created. Try again.");
    }
  };

  // The copy is the coach's own and opens like a new playbook, its title ready to be changed.
  const duplicate = (playbook: PlaybookListItem) => {
    openNew(
      duplicatePlaybook(playbook.id),
      `"${playbook.title}" could not be duplicated. Try again.`,
    );
  };

  const forget = (playbookId: string) => {
    setState((current) =>
      current.status === "ready"
        ? { ...current, playbooks: current.playbooks.filter((p) => p.id !== playbookId) }
        : current,
    );
  };

  const closeSharing = () => setSearchParams({}, { replace: true });

  // The list is read again for the role the user has in the playbook now.
  const handleTransferred = () => {
    closeSharing();
    void reload();
  };

  // Deleting can be taken back for 30 days, and still asks: the other coaches lose the playbook
  // and the players' link stops at once.
  const removePlaybook = async (playbook: PlaybookListItem) => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Delete "${playbook.title}"?`,
      consequence:
        "Its coaches no longer see it and its links stop working. You can restore it for 30 days.",
      action: "Delete",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    deletePlaybook(playbook.id)
      .then(reload)
      .catch(() => setFailure(`"${playbook.title}" could not be deleted. Try again.`));
  };

  const restore = (playbook: DeletedPlaybook) => {
    setFailure(null);
    restorePlaybook(playbook.id)
      .then(reload)
      .catch(() => setFailure(`"${playbook.title}" could not be restored. Try again.`));
  };

  const removeForever = async (playbook: DeletedPlaybook) => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Delete "${playbook.title}" with all of its plays for good?`,
      consequence: "This cannot be undone.",
      action: "Delete for good",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    removeDeletedPlaybook(playbook.id)
      .then(reload)
      .catch(() => setFailure(`"${playbook.title}" could not be deleted. Try again.`));
  };

  const addButton = (
    <button
      type="button"
      className="button button-small button-primary button-with-icon"
      aria-label="Add playbook"
      disabled={isCreating}
      onClick={addPlaybook}
    >
      <PlusIcon />
      Add
    </button>
  );

  return (
    <>
      <AppHeader />
      <main className="page">
        <div className="page-title-row">
          <h1>Playbooks</h1>
          {state.status === "ready" && state.playbooks.length > 0 && addButton}
        </div>
        <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
        {shared !== undefined && (
          <PlaybookSharing
            key={shared.id}
            playbookId={shared.id}
            title={shared.title}
            onTransferred={handleTransferred}
            onClose={closeSharing}
          />
        )}
        <CoachesDialog
          playbook={coachesOf}
          onLeft={() => {
            if (coachesOfId !== null) forget(coachesOfId);
            setCoachesOfId(null);
          }}
          onClose={() => setCoachesOfId(null)}
        />
        {state.status === "loading" && <p className="muted">Loading your playbooks.</p>}
        {state.status === "error" && (
          <p className="notice notice-error">The playbooks could not be loaded. Reload the page.</p>
        )}
        {state.status === "ready" && state.playbooks.length === 0 && (
          <div className="empty">
            <p>No playbooks yet.</p>
            <div className="empty-actions">
              {addButton}
              <span>or try the</span>
              <button
                type="button"
                className="button button-small"
                disabled={isCreating}
                onClick={() => void addSamplePlaybook()}
              >
                Sample playbook
              </button>
            </div>
            <p className="empty-note">
              {SAMPLE_PLAYS.length} plays that are yours to change, to see how the editor works.
            </p>
          </div>
        )}
        {state.status === "ready" && state.playbooks.length > 0 && (
          <ul className="playbook-list">
            {state.playbooks.map((playbook) => (
              <li key={playbook.id} className="playbook-item">
                <Link to={`/playbooks/${playbook.id}`} className="playbook-link">
                  <span className="playbook-title">{playbook.title}</span>
                  {/* A viewer's row leaves out the count and the date of the draft, which is not
                      theirs to know of: beside the date it was published, a later "Updated"
                      would say that the editors have moved on. Whose the playbook is shows only
                      where it is somebody else's: a coach's own need no name on them. */}
                  <span className="muted">
                    {playbook.role !== "viewer" &&
                      `${describePlayCount(playbook.playCount)} · Updated ${dateFormat.format(playbook.updatedAt)} · `}
                    {playbook.publishedAt === null
                      ? "Not published"
                      : `Published ${dateFormat.format(playbook.publishedAt)}`}
                    {playbook.role !== "owner" && ` · Owned by ${playbook.owner.name}`}
                    {playbook.code !== null && ` · Code ${playbook.code}`}
                  </span>
                </Link>
                {playbook.suspendedAt !== null && (
                  <span className="tag" data-tag-color="red">
                    Suspended
                  </span>
                )}
                <span className="member-role">{playbook.role}</span>
                {isAllowedIn(playbook, playbook.role, "manage-members") && (
                  <button
                    type="button"
                    className="button button-small button-quiet"
                    onClick={() => setSearchParams({ share: playbook.id })}
                  >
                    Share
                  </button>
                )}
                {isAllowedIn(playbook, playbook.role, "leave-playbook") && (
                  <button
                    type="button"
                    className="button button-small button-quiet"
                    onClick={() => setCoachesOfId(playbook.id)}
                  >
                    Coaches
                  </button>
                )}
                {isAllowedIn(playbook, playbook.role, "duplicate-playbook") && (
                  <button
                    type="button"
                    className="button button-small button-quiet"
                    disabled={isCreating}
                    onClick={() => duplicate(playbook)}
                  >
                    Duplicate
                  </button>
                )}
                {isAllowedIn(playbook, playbook.role, "delete-playbook") && (
                  <button
                    type="button"
                    className="button button-small button-quiet"
                    onClick={() => void removePlaybook(playbook)}
                  >
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {state.status === "ready" && (
          <DeletedPlaybooks
            deletedPlaybooks={state.deletedPlaybooks}
            onRestore={restore}
            onDeleteForever={(playbook) => void removeForever(playbook)}
          />
        )}
      </main>
    </>
  );
}
