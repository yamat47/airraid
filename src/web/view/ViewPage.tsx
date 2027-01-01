import { useEffect } from "react";
import type { PublishedSnapshot } from "../../shared/api";
import { PageLoading } from "../PageLoading";
import { ExportMenu } from "../published/ExportMenu";
import { describePlayCount, formatDay } from "../published/format";
import { MadeWith } from "../published/MadeWith";
import { PublishedPlaybook } from "../published/PublishedPlaybook";
import type { PlayNavigation, PublishedLinks } from "../published/types";
import { recordUsage } from "../usage/usage";
import { useDocumentTitle } from "../useDocumentTitle";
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
// errors, because a viewer meets them without anyone to ask.
export function ViewPage({ token, layout }: ViewPageProps) {
  const { state, reload, refresh } = useSnapshot(token);
  const title = state.status === "ready" ? state.playbook.title : null;

  useDocumentTitle(title);

  // What the link showed, once per screen: the password prompt and then the playbook are two.
  const shown =
    state.status !== "ready"
      ? state.status
      : state.playbook.snapshot === null
        ? "unpublished"
        : "published";
  useEffect(() => {
    if (shown !== "loading") recordUsage({ name: "view_shown", state: shown });
  }, [shown]);

  switch (state.status) {
    case "loading":
      return <PageLoading />;
    case "locked":
      return <PasswordGate token={token} onUnlocked={reload} />;
    case "gone":
      return (
        <Notice heading="This link doesn't work">Ask whoever sent it to you for a new one.</Notice>
      );
    case "failed":
      return (
        <Notice heading="Couldn't load the playbook">
          Check your connection and reload the page.
        </Notice>
      );
    case "ready":
      return state.playbook.snapshot === null ? (
        <Notice heading={state.playbook.title}>
          Nothing is published yet. Plays will appear here once the playbook is published.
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
  const printHref = `/v/${token}/print`;
  const navigation: PlayNavigation = {
    openPlayId: useOpenPlayId(),
    hrefOf: (playId) => `#${encodeURIComponent(playId)}`,
    open: openPlay,
    move: moveToPlay,
    close: closePlay,
    overviewScrollY: readOverviewScrollY,
  };

  const playbook = (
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
            {describePlayCount(snapshot.items.length)}, published {formatDay(snapshot.publishedAt)}
          </p>
          <ExportMenu
            className="overview-export"
            playbookTitle={title}
            printHref={printHref}
            links={links}
            openPlay={null}
          />
        </header>
      }
      playTitleLevel="h1"
      playAction={(play) => (
        <ExportMenu
          className="play-bar-action"
          playbookTitle={title}
          printHref={printHref}
          links={links}
          openPlay={play}
        />
      )}
      onImageError={onImageError}
    />
  );
  // The print layout says what the playbook was made with on its cover, as part of the paper.
  if (layout === "print") return playbook;

  return (
    <div className="view-page">
      {playbook}
      <footer className="view-footer">
        <MadeWith from="view_link" />
      </footer>
    </div>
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
