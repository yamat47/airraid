import { captureException } from "@sentry/browser";
import { useEffect, useState } from "react";
import type { PlayLink, PublishedItem } from "../../../shared/api";
import { drawPlayCard } from "../../published/playCard";
import { playLinkCardUrl, playLinkUrl } from "../../published/playLink";
import { SharePlayLink } from "../../published/SharePlayLink";
import { recordUsage, thenRecord } from "../../usage/usage";
import { createPlayLink, revokePlayLink, uploadPlayCard } from "../api";
import { useConfirm } from "../ui/Confirm";
import { Dialog } from "../ui/Dialog";
import { FailureNotice } from "../ui/FailureNotice";
import { Switch } from "../ui/Switch";
import { COPY_REFUSED, copyToClipboard } from "./ShareDialog";

type PlayLinkDialogProps = {
  readonly playbookId: string;
  /** The published play the dialog is about, or null while it is closed. */
  readonly play: PublishedItem | null;
  /** Where the published diagram of that play is read. */
  readonly diagramUrl: string | null;
  /** The play's link: null while it has none, undefined until the links are known. */
  readonly playLink: PlayLink | null | undefined;
  /** The link after a change the Worker confirmed; null once it is switched off. */
  readonly onChange: (playLink: PlayLink | null) => void;
  readonly onClose: () => void;
};

// The owner's dialog for the link of one play ("Play links" in docs/design.md): anyone with the
// link sees that play as it is published, and nothing else of the playbook. The link is there
// while its switch is on, as the view link is in Share.
export function PlayLinkDialog({
  playbookId,
  play,
  diagramUrl,
  playLink,
  onChange,
  onClose,
}: PlayLinkDialogProps) {
  return (
    <Dialog
      title={play === null ? "Play link" : `Play link for "${play.title}"`}
      isOpen={play !== null}
      onClose={onClose}
    >
      {/* Mounted while open only, so every opening finds no "Copied" or failure left from the
          last one, and draws the card of the play it is opened for. */}
      {play !== null && diagramUrl !== null && (
        <PlayLinkSection
          key={play.playId}
          playbookId={playbookId}
          play={play}
          diagramUrl={diagramUrl}
          playLink={playLink}
          onChange={onChange}
        />
      )}
    </Dialog>
  );
}

// The card of the play: what a chat or a timeline shows for the link. The Worker draws nothing, so
// it is drawn here from the published diagram. Null until it is drawn, and for good when it
// cannot be; the link then shows the diagram as it is.
function usePlayCard(diagramUrl: string, title: string): Blob | null {
  const [card, setCard] = useState<Blob | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(diagramUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`the diagram answered ${response.status}`);
        return response.blob();
      })
      .then((diagram) => drawPlayCard(diagram, title))
      .then((drawn) => {
        if (!controller.signal.aborted) setCard(drawn);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) captureException(error);
      });
    return () => controller.abort();
  }, [diagramUrl, title]);

  return card;
}

function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (blob === null) return;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => {
      setUrl(null);
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return url;
}

type PlayLinkSectionProps = {
  readonly playbookId: string;
  readonly play: PublishedItem;
  readonly diagramUrl: string;
  readonly playLink: PlayLink | null | undefined;
  readonly onChange: (playLink: PlayLink | null) => void;
};

function PlayLinkSection({
  playbookId,
  play,
  diagramUrl,
  playLink,
  onChange,
}: PlayLinkSectionProps) {
  const [isCopied, setIsCopied] = useState(false);
  // The switch waits for the answer: a second click would ask for the opposite of the first.
  const [isSwitching, setIsSwitching] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const confirm = useConfirm();
  const card = usePlayCard(diagramUrl, play.title);
  const cardUrl = useObjectUrl(card);
  const token = playLink?.token ?? null;
  const { playId, version } = play;

  // The card of a link that is on has to be with the Worker. A link turned on here has none yet,
  // so it is sent. A link that was on already has one from then or from the last publish, unless
  // it was lost on the way: the Worker is asked, and sent the card when it has none. A card that
  // cannot be sent costs the picture of the preview and nothing else, so the owner is not told.
  const [wasTurnedOnHere, setWasTurnedOnHere] = useState(false);
  useEffect(() => {
    if (token === null || card === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const isMissing = wasTurnedOnHere
      ? Promise.resolve(true)
      : fetch(playLinkCardUrl(token, version), { method: "HEAD", cache: "no-store", signal }).then(
          (response) => !response.ok,
        );
    isMissing
      .then((missing) => {
        if (missing && !signal.aborted) return uploadPlayCard(playbookId, playId, version, card);
      })
      .catch((error: unknown) => {
        if (!signal.aborted) captureException(error);
      });
    return () => controller.abort();
  }, [token, card, wasTurnedOnHere, playbookId, playId, version]);

  const switchTo = async (isOn: boolean) => {
    setFailure(null);
    if (isOn) {
      setIsSwitching(true);
      createPlayLink(playbookId, playId)
        .then(thenRecord({ name: "play_link_created" }))
        .then(({ playLink: created }) => {
          setWasTurnedOnHere(true);
          onChange(created);
        })
        .catch(() => setFailure("Couldn't turn on the play link. Try again."))
        .finally(() => setIsSwitching(false));
      return;
    }
    const isConfirmed = await confirm({
      title: "Turn off the play link?",
      consequence: "The link you shared will stop working. Turning it back on creates a new link.",
      action: "Turn off",
    });
    if (!isConfirmed) return;
    setIsSwitching(true);
    revokePlayLink(playbookId, playId)
      .then(() => {
        setIsCopied(false);
        onChange(null);
      })
      .catch(() => setFailure("Couldn't turn off the play link. Try again."))
      .finally(() => setIsSwitching(false));
  };

  const url = playLink == null ? null : playLinkUrl(playLink.token);

  return (
    <section className="dialog-section play-link">
      <div className="dialog-section-header">
        <h3>Anyone with the link</h3>
        <Switch
          label="Play link"
          isOn={playLink === undefined ? null : playLink !== null}
          isDisabled={isSwitching}
          onChange={(isOn) => void switchTo(isOn)}
        />
      </div>
      <p className="muted">
        They see this play as it is published (the diagram, the title, the tags, and the notes) and
        nothing else of the playbook. The page is public: it needs no account, and a search engine
        may list it.
      </p>
      <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
      {url !== null && (
        <>
          <div className="link-row">
            <input
              className="link-url"
              readOnly
              value={url}
              aria-label="Play link URL"
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="button button-small"
              onClick={() =>
                copyToClipboard(
                  url,
                  () => {
                    recordUsage({ name: "link_copied", link: "play" });
                    setIsCopied(true);
                    setFailure(null);
                  },
                  () => setFailure(COPY_REFUSED),
                )
              }
            >
              {isCopied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="play-link-ways">
            <SharePlayLink url={url} title={play.title} className="button button-small" />
            <a
              className="button button-small button-quiet"
              href={url}
              target="_blank"
              rel="noopener"
            >
              Open the page
            </a>
          </div>
        </>
      )}
      {cardUrl !== null && (
        <figure className="play-link-card">
          <img
            className="play-link-card-picture"
            src={cardUrl}
            alt={`Preview of the link: the diagram under "${play.title}"`}
          />
          <figcaption className="muted">
            What a post or a chat shows for the link. Publishing the playbook updates it.
          </figcaption>
        </figure>
      )}
    </section>
  );
}
