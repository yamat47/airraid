import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { PublishedSnapshot } from "../../../shared/api";
import { PageLoading } from "../../PageLoading";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import type { PlayNavigation } from "../../published/types";
import { useDocumentTitle } from "../../useDocumentTitle";
import { getPlaybook, getSnapshot } from "../api";
import { publishedLinks } from "./PlaybookView";

type PrintState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | {
      readonly status: "ready";
      readonly title: string;
      readonly snapshot: PublishedSnapshot | null;
    };

// The print layout has no play to open and nowhere to move to.
const NO_NAVIGATION: PlayNavigation = {
  openPlayId: null,
  hrefOf: () => "",
  open: () => {},
  move: () => {},
  close: () => {},
  overviewScrollY: () => 0,
};

// /playbooks/<id>/print: the print layout of the published version, for a coach of the playbook.
// It is the layout the players' link has, read behind the session, so the PDF needs no link.
export function PlaybookPrint() {
  const { id } = useParams();
  const playbookId = id ?? "";
  const [state, setState] = useState<PrintState>({ status: "loading" });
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

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error" || state.snapshot === null) {
    return (
      <main className="page">
        <p className="notice">
          {state.status === "error"
            ? "The playbook could not be loaded. Reload the page."
            : "Nothing is published yet, so there is nothing to print."}{" "}
          <Link to={`/playbooks/${playbookId}`}>Back to the playbook</Link>
        </p>
      </main>
    );
  }

  return (
    <PublishedPlaybook
      title={state.title}
      snapshot={state.snapshot}
      layout="print"
      links={publishedLinks(playbookId)}
      navigation={NO_NAVIGATION}
      overviewHeader={null}
      playTitleLevel="h2"
      onImageError={() => {}}
    />
  );
}
