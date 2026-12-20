import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import type { PlaybookResponse } from "../../../shared/api";
import { AppHeader } from "../AppHeader";
import { ApiError, getPlaybook } from "../api";
import { PlaybookWorkspace } from "../playbook/PlaybookWorkspace";

type EditorState =
  | { readonly status: "loading" }
  | { readonly status: "not-found" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly response: PlaybookResponse };

// /playbooks/<id>/edit: loads the playbook, then hands it to the workspace, which owns it from there.
export function PlaybookEditor() {
  const { id } = useParams();
  const playbookId = id ?? "";
  // Set by the list page on the navigation that follows "Add" (Playbooks.tsx).
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew === true;
  const [state, setState] = useState<EditorState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    getPlaybook(playbookId, controller.signal)
      .then((response) => setState({ status: "ready", response }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const isNotFound = error instanceof ApiError && error.status === 404;
        setState({ status: isNotFound ? "not-found" : "error" });
      });
    return () => controller.abort();
  }, [playbookId]);

  switch (state.status) {
    case "loading":
      return <AppHeader />;
    case "not-found":
      return (
        <>
          <AppHeader />
          <main className="page">
            <h1>Playbook not found</h1>
            <p>
              It may have been deleted, or you are not a member of it.{" "}
              <Link to="/playbooks">Back to your playbooks</Link>.
            </p>
          </main>
        </>
      );
    case "error":
      return (
        <>
          <AppHeader />
          <main className="page">
            <p className="notice notice-error">
              The playbook could not be loaded. Reload the page.
            </p>
          </main>
        </>
      );
    case "ready":
      return (
        <PlaybookWorkspace
          key={state.response.playbook.id}
          playbook={state.response.playbook}
          role={state.response.role}
          initialPlays={state.response.plays}
          initialDeletedPlays={state.response.deletedPlays}
          initialTags={state.response.tags}
          initialPlayTagIds={state.response.playTagIds}
          isNew={isNew}
        />
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}
