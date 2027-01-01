import { type ReactNode, useEffect, useState } from "react";
import type { PublicPlayResponse } from "../../shared/api";
import { PageLoading } from "../PageLoading";
import { EnlargedDiagram } from "../published/EnlargedDiagram";
import { MadeWith } from "../published/MadeWith";
import { Notes } from "../published/Notes";
import { playLinkDiagramUrl, playLinkUrl } from "../published/playLink";
import { SharePlayLink } from "../published/SharePlayLink";
import { TagChip } from "../tags/TagChip";
import { named } from "../usage/events";
import { recordUsage } from "../usage/usage";
import { useDocumentTitle } from "../useDocumentTitle";
import { fetchPlay, type PlayResult } from "./api";

type PlayState = { readonly status: "loading" } | PlayResult;

// /p/<token>: one published play, for anyone who has its link ("Play links" in docs/design.md).
// Whoever opens it has most likely never heard of AirRaid, so the page says what the play was
// drawn with and where one's own starts. A link that leads to no play is a screen of the page,
// not an error, because a visitor meets it without anyone to ask.
export function PlayPage({ token }: { readonly token: string }) {
  const [state, setState] = useState<PlayState>({ status: "loading" });
  // Counts the reads asked for after the first, which is what a diagram that did not load asks for.
  const [readAgain, setReadAgain] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: readAgain is what asks for another read
  useEffect(() => {
    const controller = new AbortController();
    void fetchPlay(token, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      // A read under a play that is showing keeps it when the request fails: a failed request
      // says nothing about the play.
      setState((current) =>
        result.status === "failed" && current.status === "ready" ? current : result,
      );
    });
    return () => controller.abort();
  }, [token, readAgain]);

  useDocumentTitle(state.status === "ready" ? state.play.title : null);

  const shown = state.status === "ready" ? "published" : state.status;
  useEffect(() => {
    if (shown !== "loading") recordUsage({ name: "play_shown", state: shown });
  }, [shown]);

  switch (state.status) {
    case "loading":
      return (
        <Page>
          <PageLoading />
        </Page>
      );
    case "gone":
      return (
        <Page>
          <Notice heading="This link doesn't work">
            The play was taken down, or the link is not complete.
          </Notice>
        </Page>
      );
    case "failed":
      return (
        <Page>
          <Notice heading="Couldn't load the play">
            Check your connection and reload the page.
          </Notice>
        </Page>
      );
    case "ready":
      return (
        <Page>
          <Play
            token={token}
            play={state.play}
            // The diagram's address holds the version, and the Worker answers only the published
            // one: a diagram that does not load was most likely published again since the read.
            onImageError={() => setReadAgain((count) => count + 1)}
          />
        </Page>
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

// The ways on to the service say that the visit came from a play link, as "Made with AirRaid" does
// on what else is handed on ("Usage records" in docs/design.md).
const HOME = "/?utm_source=play_link&utm_medium=play_page";
const SAMPLE = "/sample?utm_source=play_link&utm_medium=play_page";

// What is around the play on every screen of the page: the name over it, and under it what
// AirRaid is and the ways on.
function Page({ children }: { readonly children: ReactNode }) {
  return (
    <div className="play-page">
      <header className="play-page-header">
        <a className="play-page-brand" href={HOME} {...named("play_page_home")}>
          AirRaid
        </a>
      </header>
      {children}
      <footer className="play-page-footer">
        <div className="play-page-pitch">
          <MadeWith from="play_link" />
          <p>
            A playbook editor for American football. Draw plays on a field measured in real yards,
            and the team reads them on a phone at one link.
          </p>
        </div>
        <div className="play-page-ways">
          <a className="view-button" href={HOME} {...named("play_page_start")}>
            Draw your own plays
          </a>
          <a
            className="view-button view-button-framed"
            href={SAMPLE}
            {...named("play_page_sample")}
          >
            See a sample playbook
          </a>
        </div>
      </footer>
    </div>
  );
}

type PlayProps = {
  readonly token: string;
  readonly play: PublicPlayResponse;
  readonly onImageError: () => void;
};

// The play as the view page shows one (PlayScreen), without what moves between plays: here there
// is one. The diagram is enlarged by a tap in the same way.
function Play({ token, play, onImageError }: PlayProps) {
  const [isEnlarged, setIsEnlarged] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const diagramUrl = playLinkDiagramUrl(token, play.version);
  const url = playLinkUrl(token);

  const copy = () => {
    navigator.clipboard.writeText(url).then(
      () => {
        recordUsage({ name: "link_copied", link: "play" });
        setIsCopied(true);
      },
      () => {
        // The address is in the address bar, which is where a visitor copies it from then.
      },
    );
  };

  return (
    <main className="play-page-main">
      <article className="play-body">
        <div className="play-stage">
          <button type="button" className="play-stage-enlarge" onClick={() => setIsEnlarged(true)}>
            <img
              key={play.version}
              src={diagramUrl}
              alt={`Diagram of ${play.title}`}
              onError={onImageError}
            />
            <span className="play-stage-enlarge-mark">
              <EnlargeIcon />
              <span className="visually-hidden">Enlarge</span>
            </span>
          </button>
        </div>
        <div className="play-side">
          <div className="play-text">
            <h1 className="play-text-title">{play.title}</h1>
            {play.tags.length > 0 && (
              <p className="play-text-tags">
                {play.tags.map((tag) => (
                  <TagChip key={tag.name} tag={tag} />
                ))}
              </p>
            )}
            {play.notes.trim() !== "" && <Notes className="play-text-notes" text={play.notes} />}
            <div className="play-page-share">
              <SharePlayLink
                url={url}
                title={play.title}
                className="view-button view-button-framed"
              />
              <button type="button" className="view-button view-button-framed" onClick={copy}>
                {isCopied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
        </div>
      </article>
      {isEnlarged && (
        <EnlargedDiagram src={diagramUrl} title={play.title} onClose={() => setIsEnlarged(false)} />
      )}
    </main>
  );
}

function Notice({ heading, children }: { readonly heading: string; readonly children: ReactNode }) {
  return (
    <main className="play-page-notice">
      <h1>{heading}</h1>
      <p>{children}</p>
    </main>
  );
}

// Four corners pulled apart: the diagram can be had larger. Decoration, named by the text beside it.
function EnlargeIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" />
    </svg>
  );
}
