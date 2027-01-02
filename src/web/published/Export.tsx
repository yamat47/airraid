import { useState } from "react";
import { thenRecord } from "../usage/usage";
import { exportDiagramAsPng, playFileName } from "./exportPng";
import { DownloadIcon } from "./icons";
import { PageLink } from "./PageLink";
import type { NumberedItem, PublishedLinks } from "./types";

// The published playbook comes as two files, and each is an action of what it is a file of. The
// PNG is the diagram of one play, in the bar of the open play, because it is what a user posts or
// pastes somewhere, one at a time. The PDF is the whole playbook, among the playbook's actions.

type PngActionProps = {
  readonly className: string;
  readonly playbookTitle: string;
  readonly links: PublishedLinks;
  readonly play: NumberedItem;
};

// The bar has room for two words, so a failure shows as the button that tries again, and says
// what was not done to a screen reader.
export function PngAction({ className, playbookTitle, links, play }: PngActionProps) {
  const [status, setStatus] = useState<"idle" | "exporting" | "failed">("idle");

  const exportPng = () => {
    setStatus("exporting");
    exportDiagramAsPng(
      links.imageUrl(play.item),
      playFileName(playbookTitle, play.number, play.item.title),
    )
      .then(thenRecord({ name: "png_exported" }))
      .then(
        () => setStatus("idle"),
        (error: unknown) => {
          setStatus("failed");
          // To the error tracker, which listens on the window: the view page loads it beside the
          // page and this module must not pull it in.
          reportError(error);
        },
      );
  };

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={status === "exporting"}
        aria-label={status === "failed" ? undefined : "Export PNG"}
        onClick={exportPng}
      >
        <DownloadIcon />
        {status === "failed" ? "Try again" : <span className="play-bar-action-word">PNG</span>}
      </button>
      {status === "failed" && (
        <span className="visually-hidden" role="alert">
          Couldn't export the diagram.
        </span>
      )}
    </>
  );
}

type PdfLinkProps = {
  readonly className: string;
  /** In a menu the item says what it does in words alone. */
  readonly isMenuItem?: boolean;
  readonly printHref: string;
  readonly links: PublishedLinks;
};

// A link to the print layout, which is where the PDF is made.
export function PdfLink({ className, isMenuItem = false, printHref, links }: PdfLinkProps) {
  return (
    <PageLink className={className} href={printHref} links={links}>
      {isMenuItem ? (
        "Export PDF"
      ) : (
        <>
          <DownloadIcon />
          PDF
        </>
      )}
    </PageLink>
  );
}
