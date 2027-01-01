import { type ReactNode, useEffect, useState } from "react";
import type { PublicPlayResponse } from "../../shared/api";
import { PageLoading } from "../PageLoading";
import { EnlargedDiagram } from "../published/EnlargedDiagram";
import { MadeWith } from "../published/MadeWith";
import { Notes } from "../published/Notes";
import { playLinkDiagramUrl, playLinkUrl } from "../published/playLink";
import { TagChip } from "../tags/TagChip";
import { named } from "../usage/events";
import { recordUsage } from "../usage/usage";
import { useDocumentTitle } from "../useDocumentTitle";
import { fetchPlay, type PlayResult } from "./api";

type PlayState = { readonly status: "loading" } | PlayResult;

// /p/<token>: one published play, for whoever was given its link ("Play links" in
// docs/design.md). They came to read the play, so the page is the play and little else: the name
// of the service over it and "Made with AirRaid" under it, each a link to the landing page. A
// link that leads to no play is a screen of the page, not an error, because a visitor meets it
// without anyone to ask.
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
        <Play
          token={token}
          play={state.play}
          // The diagram's address holds the version, and the Worker answers only the published
          // one: a diagram that does not load was most likely published again since the read.
          onImageError={() => setReadAgain((count) => count + 1)}
        />
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

// The name over the play says that the visit came from a play link, as "Made with AirRaid" does on
// what else is handed on ("Usage records" in docs/design.md).
const HOME = "/?utm_source=play_link&utm_medium=play_page";

type PageProps = {
  /** What the header holds beside the name: the way to hand the play on, while one is showing. */
  readonly action?: ReactNode;
  readonly children: ReactNode;
};

// What is around the play on every screen of the page: the name over it, and nothing else. The
// page is for reading the play, so it does not say what AirRaid is; the name leads to the page
// that does.
function Page({ action, children }: PageProps) {
  return (
    <div className="play-page">
      <header className="play-page-header">
        <a className="play-page-brand" href={HOME} {...named("play_page_home")}>
          AirRaid
        </a>
        {action}
      </header>
      {children}
    </div>
  );
}

type PlayProps = {
  readonly token: string;
  readonly play: PublicPlayResponse;
  readonly onImageError: () => void;
};

// The play as the view page shows one (PlayScreen), without what moves between plays: here there
// is one. The diagram is enlarged by a tap in the same way, and the foot is the view page's.
function Play({ token, play, onImageError }: PlayProps) {
  const [isEnlarged, setIsEnlarged] = useState(false);
  const diagramUrl = playLinkDiagramUrl(token, play.version);

  return (
    <Page action={<Share url={playLinkUrl(token)} title={play.title} />}>
      <main className="play-page-main">
        <article className="play-body">
          <div className="play-stage">
            <button
              type="button"
              className="play-stage-enlarge"
              onClick={() => setIsEnlarged(true)}
            >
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
            </div>
          </div>
        </article>
        {isEnlarged && (
          <EnlargedDiagram
            src={diagramUrl}
            title={play.title}
            onClose={() => setIsEnlarged(false)}
          />
        )}
      </main>
      <footer className="play-page-footer">
        <MadeWith from="play_link" />
      </footer>
    </Page>
  );
}

// How long the button says that the link was copied before it is Share again.
const COPIED_FOR_MS = 2000;

// One way to hand the play on, and the device's own: its share sheet, which lists the apps this
// reader sends things with. The page names no service itself, since whoever opened the link came
// to read the play. Where the browser has no sheet (most of them on a desktop), the button copies
// the link.
function Share({ url, title }: { readonly url: string; readonly title: string }) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), COPIED_FOR_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);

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

  const share = () => {
    if (typeof navigator.share !== "function") {
      copy();
      return;
    }
    navigator.share({ title, url }).then(
      () => recordUsage({ name: "play_link_shared", to: "sheet" }),
      (error: unknown) => {
        // Closing the sheet without choosing is an answer, not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
        copy();
      },
    );
  };

  return (
    <button
      type="button"
      className="view-button view-button-framed play-page-share"
      onClick={share}
    >
      <ShareIcon />
      {/* Said to a screen reader when it changes, which the look alone does not do. */}
      <span aria-live="polite">{isCopied ? "Link copied" : "Share"}</span>
    </button>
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

// A box with an arrow out of it: the mark the share sheet goes by. Decoration, named by the text
// beside it.
function ShareIcon() {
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
      <path d="M8 10V2M5 4.5 8 1.75l3 2.75M4.5 7.5h-1v6.75h9V7.5h-1" />
    </svg>
  );
}
