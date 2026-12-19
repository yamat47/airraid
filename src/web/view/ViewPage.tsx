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
  const { state, reload, refresh } = useSnapshot(token);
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
      return (
        <PublishedPlaybook
          token={token}
          playbook={state.playbook}
          layout={layout}
          onImageError={refresh}
        />
      );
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
  /**
   * A diagram did not load. The image route answers only the versions of the current snapshot, so
   * the usual cause is a publish since this page read the snapshot, and reading it again fixes it.
   */
  readonly onImageError: () => void;
};

function PublishedPlaybook({ token, playbook, layout, onImageError }: PublishedPlaybookProps) {
  const openPlayId = useOpenPlayId();
  const { title, snapshot } = playbook;

  if (snapshot === null) {
    return (
      <Notice heading={title}>
        Nothing is published yet. The plays appear here once your coach publishes the playbook.
      </Notice>
    );
  }
  if (layout === "print") {
    // Keyed by the publish, so the count of loaded diagrams starts over with a new set of images.
    return (
      <PrintLayout
        key={snapshot.publishedAt}
        token={token}
        title={title}
        snapshot={snapshot}
        onImageError={onImageError}
      />
    );
  }

  const openIndex = snapshot.items.findIndex((item) => item.playId === openPlayId);
  if (openIndex === -1) {
    return <Overview token={token} title={title} snapshot={snapshot} onImageError={onImageError} />;
  }
  return (
    <PlayScreen
      token={token}
      items={snapshot.items}
      index={openIndex}
      onImageError={onImageError}
    />
  );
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
