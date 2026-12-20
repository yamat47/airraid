import { useEffect, useState } from "react";
import type { PublishedTag, ViewSnapshotItem, ViewSnapshotResponse } from "../../shared/api";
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

/** A published play with the number it has in the playbook, which a filter does not change. */
export type NumberedItem = {
  readonly item: ViewSnapshotItem;
  readonly number: number;
};

// The tags the published plays carry, each once, in the order they first appear.
function tagsOf(items: readonly ViewSnapshotItem[]): PublishedTag[] {
  const byName = new Map<string, PublishedTag>();
  for (const item of items) {
    for (const tag of item.tags) {
      if (!byName.has(tag.name)) byName.set(tag.name, tag);
    }
  }
  return [...byName.values()];
}

function PublishedPlaybook({ token, playbook, layout, onImageError }: PublishedPlaybookProps) {
  const openPlayId = useOpenPlayId();
  // The names of the tags the overview is narrowed to. It is kept here and not in the overview,
  // so a play opened from a narrowed overview moves among the plays that were on it.
  const [filter, setFilter] = useState<readonly string[]>([]);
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

  const tags = tagsOf(snapshot.items);
  // A tag that the next publish no longer has drops out of the filter with it.
  const activeFilter = filter.filter((name) => tags.some((tag) => tag.name === name));
  const numbered = snapshot.items.map((item, index) => ({ item, number: index + 1 }));
  const shown = numbered.filter(({ item }) =>
    activeFilter.every((name) => item.tags.some((tag) => tag.name === name)),
  );

  // A play that the filter leaves out can still be opened by its address: it is then shown among
  // all the plays.
  const openAmong = shown.some(({ item }) => item.playId === openPlayId) ? shown : numbered;
  const openIndex = openAmong.findIndex(({ item }) => item.playId === openPlayId);
  if (openIndex === -1) {
    return (
      <Overview
        token={token}
        title={title}
        publishedAt={snapshot.publishedAt}
        playCount={numbered.length}
        items={shown}
        tags={tags}
        filter={activeFilter}
        onFilterChange={setFilter}
        onImageError={onImageError}
      />
    );
  }
  return (
    <PlayScreen token={token} items={openAmong} index={openIndex} onImageError={onImageError} />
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
