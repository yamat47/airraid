import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { PublishedSnapshot } from "../../../shared/api";
import { PageLoading } from "../../PageLoading";
import { NO_NAVIGATION } from "../../published/noNavigation";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import { useDocumentTitle } from "../../useDocumentTitle";
import { getPlaybook, getSnapshot } from "../api";
import { useOpenPlaybookId, usePlaybookPlace } from "../playbook/place";
import { usePublishedLinks } from "../playbook/usePublishedLinks";

type PrintState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | {
      readonly status: "ready";
      readonly title: string;
      readonly snapshot: PublishedSnapshot | null;
    };

// The print layout of the published version for someone in the playbook, at /playbooks/<id>/print.
// It is the layout the view link has, read behind the session, so the PDF needs no link.
export function PlaybookPrint() {
  const place = usePlaybookPlace();
  const playbookId = useOpenPlaybookId();
  const [state, setState] = useState<PrintState>({ status: "loading" });
  const links = usePublishedLinks(playbookId, state.status === "ready" ? state.snapshot : null);
  // The title is also what the browser names the file of a print to PDF after.
  useDocumentTitle(state.status === "ready" ? state.title : null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getPlaybook(playbookId, controller.signal),
      getSnapshot(playbookId, controller.signal),
    ])
      .then(([{ playbook }, { snapshot }]) =>
        setState({ status: "ready", title: playbook.title, snapshot }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [playbookId]);

  if (state.status === "loading" || links === null) return <PageLoading />;
  if (state.status === "error" || state.snapshot === null) {
    return (
      <main className="page">
        <p className="notice">
          {state.status === "error"
            ? "Couldn't load the playbook. Reload the page."
            : "Nothing is published yet, so there's nothing to print."}{" "}
          <Link to={place.viewPath(playbookId)}>Back to the playbook</Link>
        </p>
      </main>
    );
  }

  return (
    <PublishedPlaybook
      title={state.title}
      snapshot={state.snapshot}
      layout="print"
      links={links}
      navigation={NO_NAVIGATION}
      overviewHeader={null}
      playTitleLevel="h2"
      onImageError={() => {}}
    />
  );
}
