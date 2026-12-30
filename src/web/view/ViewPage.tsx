import { useEffect } from "react";
import type { PublishedSnapshot } from "../../shared/api";
import { PageLoading } from "../PageLoading";
import { describePlayCount, formatPublishedAt } from "../published/format";
import { PublishedPlaybook } from "../published/PublishedPlaybook";
import type { PlayNavigation, PublishedLinks } from "../published/types";
import { imageUrl } from "./api";
import { PasswordGate } from "./PasswordGate";
import { closePlay, moveToPlay, openPlay, readOverviewScrollY, useOpenPlayId } from "./playHash";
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
      return <PageLoading />;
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
      return state.playbook.snapshot === null ? (
        <Notice heading={state.playbook.title}>
          Nothing is published yet. The plays appear here once your coach publishes the playbook.
        </Notice>
      ) : (
        <SharedPlaybook
          token={token}
          title={state.playbook.title}
          snapshot={state.playbook.snapshot}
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

type SharedPlaybookProps = {
  readonly token: string;
  readonly title: string;
  readonly snapshot: PublishedSnapshot;
  readonly layout: "screen" | "print";
  readonly onImageError: () => void;
};

// The published playbook behind a view link: the images come from the link's own routes, and the
// open play lives in the hash (playHash.ts).
function SharedPlaybook({ token, title, snapshot, layout, onImageError }: SharedPlaybookProps) {
  const links: PublishedLinks = {
    imageUrl: (item) => imageUrl(token, item),
    overviewHref: `/v/${token}`,
  };
  const navigation: PlayNavigation = {
    openPlayId: useOpenPlayId(),
    hrefOf: (playId) => `#${encodeURIComponent(playId)}`,
    open: openPlay,
    move: moveToPlay,
    close: closePlay,
    overviewScrollY: readOverviewScrollY,
  };

  return (
    <PublishedPlaybook
      title={title}
      snapshot={snapshot}
      layout={layout}
      links={links}
      navigation={navigation}
      overviewHeader={
        <header className="overview-header">
          <h1>{title}</h1>
          <p className="overview-meta">
            {describePlayCount(snapshot.items.length)}, published{" "}
            {formatPublishedAt(snapshot.publishedAt)}
          </p>
          <a className="overview-pdf" href={`/v/${token}/print`}>
            PDF
          </a>
        </header>
      }
      playTitleLevel="h1"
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
