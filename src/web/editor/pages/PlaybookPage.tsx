import { useEffect, useState } from "react";
import { Navigate, useMatch } from "react-router";
import type { PlaybookResponse } from "../../../shared/api";
import { isAllowedIn } from "../../../shared/roles";
import { PageLoading } from "../../PageLoading";
import { AppHeader } from "../AppHeader";
import { ApiError, getPlaybook } from "../api";
import { PlaybookUnavailable } from "../playbook/PlaybookUnavailable";
import { PlaybookWorkspace } from "../playbook/PlaybookWorkspace";
import { useOpenPlaybookId, usePlaybookPlace } from "../playbook/place";
import { useOneTimeFlag } from "../ui/useOneTimeFlag";
import { SuspendedPlaybook } from "./SuspendedPlaybook";

type PageState =
  | { readonly status: "loading" }
  | { readonly status: "not-found" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly response: PlaybookResponse };

// The page of a playbook, at /playbooks/<id> and /playbooks/<id>/edit: loads the playbook, then
// hands it to the workspace, which owns it from there. The two addresses are one page, so that
// going from View of a play to Edit of it changes what is under the play's name and nothing
// around it: the first has the open play to be read, the second to be changed.
export function PlaybookPage() {
  const place = usePlaybookPlace();
  const playbookId = useOpenPlaybookId();
  const isEditing = useMatch(place.editPath(playbookId)) !== null;
  // Set by the list page on the navigation that follows "Add" (Playbooks.tsx).
  const isNew = useOneTimeFlag("isNew");
  const [state, setState] = useState<PageState>({ status: "loading" });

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
      // A suspended playbook, which nobody changes, is read as it was published and no more.
      if (!isAllowedIn(state.response.playbook, state.response.role, "edit-plays")) {
        if (isEditing) return <Navigate to={place.viewPath(playbookId)} replace />;
        return <SuspendedPlaybook key={state.response.playbook.id} loaded={state.response} />;
      }
      return (
        <PlaybookWorkspace
          key={state.response.playbook.id}
          playbook={state.response.playbook}
          role={state.response.role}
          mode={isEditing ? "edit" : "view"}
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
