import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { PlaybookListItem } from "../../../shared/api";
import { isRoleAllowed } from "../../../shared/roles";
import { AppHeader } from "../AppHeader";
import {
  createPlay,
  createPlaybook,
  createTemplate,
  deletePlaybook,
  getPlaybooks,
  setPlayHidden,
} from "../api";
import { PlaybookSharing } from "../playbook/PlaybookSharing";
import { SAMPLE_PLAYS } from "../starter/plays";
import { STARTER_TEMPLATES } from "../starter/templates";
import { PlusIcon } from "../ui/icons";

type ListState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly playbooks: readonly PlaybookListItem[] };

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
  const navigate = useNavigate();
  const [state, setState] = useState<ListState>({ status: "loading" });
  // A request that creates a playbook is out: a second click would create a second one.
  const [isCreating, setIsCreating] = useState(false);
  // The playbook whose Share dialog is open is in the address, so that another page can link to it.
  const [searchParams, setSearchParams] = useSearchParams();
  const sharedId = searchParams.get("share");
  const shared =
    state.status === "ready"
      ? state.playbooks.find(
          (playbook) => playbook.id === sharedId && isRoleAllowed(playbook.role, "manage-members"),
        )
      : undefined;

  useEffect(() => {
    const controller = new AbortController();
    getPlaybooks(controller.signal)
      .then(({ playbooks }) => setState({ status: "ready", playbooks }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  // The playbook exists before it has a name: it is created as it is and opened, and its title is
  // the first thing the editor offers to type.
  const addPlaybook = () => {
    setIsCreating(true);
    createPlaybook({ title: NEW_PLAYBOOK_TITLE })
      .then(async ({ playbook }) => {
        await addStarterTemplates(playbook.id);
        await navigate(`/playbooks/${playbook.id}/edit`, { state: { isNew: true } });
      })
      .catch(() => {
        setIsCreating(false);
        window.alert("The playbook could not be created. Try again.");
      });
  };

  // A playbook to try the editor on: the coach owns it like any other and changes or deletes it
  // freely. The plays go in one after the other, since the Worker puts each after the last one.
  const addSamplePlaybook = async () => {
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
      // A playbook with some of the plays is not the sample: it is taken away again, and the
      // list is read again in case that failed too.
      if (playbookId !== undefined) await deletePlaybook(playbookId).catch(() => {});
      await getPlaybooks()
        .then(({ playbooks }) => setState({ status: "ready", playbooks }))
        .catch(() => {});
      setIsCreating(false);
      window.alert("The sample playbook could not be created. Try again.");
    }
  };

  const closeSharing = () => setSearchParams({}, { replace: true });

  // The list is read again for the role the user has in the playbook now.
  const handleTransferred = () => {
    closeSharing();
    getPlaybooks()
      .then(({ playbooks }) => setState({ status: "ready", playbooks }))
      .catch(() => setState({ status: "error" }));
  };

  const removePlaybook = (playbook: PlaybookListItem) => {
    const confirmed = window.confirm(
      `Delete "${playbook.title}" with all of its plays? This cannot be undone.`,
    );
    if (!confirmed) return;
    deletePlaybook(playbook.id)
      .then(() => {
        setState((current) =>
          current.status === "ready"
            ? { ...current, playbooks: current.playbooks.filter((p) => p.id !== playbook.id) }
            : current,
        );
      })
      .catch(() => window.alert("The playbook could not be deleted. Try again."));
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
        {shared !== undefined && (
          <PlaybookSharing
            key={shared.id}
            playbookId={shared.id}
            title={shared.title}
            onTransferred={handleTransferred}
            onClose={closeSharing}
          />
        )}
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
                  <span className="muted">
                    Updated {dateFormat.format(playbook.updatedAt)} · {playbook.role}
                    {playbook.code !== null && ` · ${playbook.code}`}
                  </span>
                </Link>
                {isRoleAllowed(playbook.role, "manage-members") && (
                  <button
                    type="button"
                    className="button button-small button-quiet"
                    onClick={() => setSearchParams({ share: playbook.id })}
                  >
                    Share
                  </button>
                )}
                {isRoleAllowed(playbook.role, "delete-playbook") && (
                  <button
                    type="button"
                    className="button button-small button-quiet"
                    onClick={() => removePlaybook(playbook)}
                  >
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
