import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { PlaybookListItem } from "../../../shared/api";
import { isRoleAllowed } from "../../../shared/roles";
import { createPlaybook, deletePlaybook, getPlaybooks } from "../api";

type ListState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly playbooks: readonly PlaybookListItem[] };

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export function Playbooks() {
  const navigate = useNavigate();
  const [state, setState] = useState<ListState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getPlaybooks(controller.signal)
      .then(({ playbooks }) => setState({ status: "ready", playbooks }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  // A prompt is enough for one required field; the title is renamed in the editor later.
  const addPlaybook = () => {
    const title = window.prompt("Title of the new playbook")?.trim();
    if (title === undefined || title === "") return;
    createPlaybook({ title })
      .then(({ playbook }) => navigate(`/playbooks/${playbook.id}`))
      .catch(() => window.alert("The playbook could not be created. Try again."));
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

  return (
    <main className="page">
      <div className="page-title-row">
        <h1>Playbooks</h1>
        <button type="button" className="button button-primary" onClick={addPlaybook}>
          New playbook
        </button>
      </div>
      {state.status === "loading" && <p className="muted">Loading your playbooks.</p>}
      {state.status === "error" && (
        <p className="notice notice-error">The playbooks could not be loaded. Reload the page.</p>
      )}
      {state.status === "ready" && state.playbooks.length === 0 && (
        <p className="empty">No playbooks yet. Start with "New playbook".</p>
      )}
      {state.status === "ready" && state.playbooks.length > 0 && (
        <ul className="playbook-list">
          {state.playbooks.map((playbook) => (
            <li key={playbook.id} className="playbook-item">
              <Link to={`/playbooks/${playbook.id}`} className="playbook-link">
                <span className="playbook-title">{playbook.title}</span>
                <span className="muted">
                  Updated {dateFormat.format(playbook.updatedAt)} · {playbook.role}
                </span>
              </Link>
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
  );
}
