import { useEffect } from "react";
import type { ViewSnapshotResponse } from "../../shared/api";
import { Overview } from "./Overview";
import { PasswordGate } from "./PasswordGate";
import { PlayScreen } from "./PlayScreen";
import { PrintLayout } from "./PrintLayout";
import { useOpenPlayId } from "./playHash";
import { useSnapshot } from "./useSnapshot";

type ViewPageProps = {
  readonly token: string;
  readonly layout: "screen" | "print";
};

// /v/<token> and /v/<token>/print: fetches the snapshot and shows the screen its answer calls for.
// The password prompt, the missing link, and the empty playbook are screens of this page, not
// errors, because a player meets them without anyone to ask.
export function ViewPage({ token, layout }: ViewPageProps) {
  const { state, reload } = useSnapshot(token);
  const title = state.status === "ready" ? state.playbook.title : null;

  useEffect(() => {
    document.title = title === null ? "Airraid" : `${title} - Airraid`;
  }, [title]);

  switch (state.status) {
    case "loading":
      return null;
    case "locked":
      return <PasswordGate token={token} onUnlocked={reload} />;
    case "gone":
      return (
        <Notice heading="This link is not available">Ask your coach for the current link.</Notice>
      );
    case "failed":
      return (
        <Notice heading="The playbook could not be loaded">
          Check your connection and reload the page.
        </Notice>
      );
    case "ready":
      return <PublishedPlaybook token={token} playbook={state.playbook} layout={layout} />;
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

type PublishedPlaybookProps = {
  readonly token: string;
  readonly playbook: ViewSnapshotResponse;
  readonly layout: "screen" | "print";
};

function PublishedPlaybook({ token, playbook, layout }: PublishedPlaybookProps) {
  const openPlayId = useOpenPlayId();
  const { title, snapshot } = playbook;

  if (snapshot === null) {
    return (
      <Notice heading={title}>
        Nothing is published yet. The plays appear here once your coach publishes the playbook.
      </Notice>
    );
  }
  if (layout === "print") return <PrintLayout token={token} title={title} snapshot={snapshot} />;

  const openIndex = snapshot.items.findIndex((item) => item.playId === openPlayId);
  if (openIndex === -1) return <Overview token={token} title={title} snapshot={snapshot} />;
  return <PlayScreen token={token} items={snapshot.items} index={openIndex} />;
}

type NoticeProps = {
  readonly heading: string;
  readonly children: string;
};

function Notice({ heading, children }: NoticeProps) {
  return (
    <main className="view-notice">
      <h1>{heading}</h1>
      <p>{children}</p>
    </main>
  );
}
