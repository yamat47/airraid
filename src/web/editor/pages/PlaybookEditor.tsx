import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import type { PlaybookResponse } from "../../../shared/api";
import { isAllowedIn } from "../../../shared/roles";
import { PageLoading } from "../../PageLoading";
import { AppHeader } from "../AppHeader";
import { ApiError, getPlaybook } from "../api";
import { PlaybookUnavailable } from "../playbook/PlaybookUnavailable";
import { PlaybookWorkspace } from "../playbook/PlaybookWorkspace";
import { useOpenPlaybookId, usePlaybookPlace } from "../playbook/place";
import { useOneTimeFlag } from "../ui/useOneTimeFlag";

type EditorState =
  | { readonly status: "loading" }
  | { readonly status: "not-found" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly response: PlaybookResponse };

// Edit, at /playbooks/<id>/edit: loads the playbook, then hands it to the workspace, which owns it from there.
export function PlaybookEditor() {
  const place = usePlaybookPlace();
  const playbookId = useOpenPlaybookId();
  // Set by the list page on the navigation that follows "Add" (Playbooks.tsx).
  const isNew = useOneTimeFlag("isNew");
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
      return (
        <>
          <AppHeader />
          <PageLoading />
        </>
      );
    case "not-found":
    case "error":
      return <PlaybookUnavailable reason={state.status} />;
    case "ready":
      // A suspended playbook, which nobody changes, has View and nothing here.
      if (!isAllowedIn(state.response.playbook, state.response.role, "edit-plays")) {
        return <Navigate to={place.viewPath(playbookId)} replace />;
      }
      return (
        <PlaybookWorkspace
          key={state.response.playbook.id}
          playbook={state.response.playbook}
          role={state.response.role}
          initialPlays={state.response.plays}
          initialDeletedPlays={state.response.deletedPlays}
          initialTags={state.response.tags}
          initialPlayTagIds={state.response.playTagIds}
          initialTemplates={state.response.templates}
          people={state.response.people}
          isNew={isNew}
          onTransferred={() =>
            setState({ status: "ready", response: { ...state.response, role: "editor" } })
          }
        />
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}
