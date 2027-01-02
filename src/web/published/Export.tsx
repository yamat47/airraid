import { useState } from "react";
import { thenRecord } from "../usage/usage";
import { exportDiagramAsPng } from "./exportPng";
import { DownloadIcon } from "./icons";
import { PageLink } from "./PageLink";
import type { PublishedLinks } from "./types";

// A playbook comes as two files, and each is an action of what it is a file of. The
// PNG is the diagram of one play, in the bar of the open play, because it is what a user posts or
// pastes somewhere, one at a time. The PDF is the whole playbook, among the playbook's actions.

type PngActionProps = {
  readonly className: string;
  /** Where the diagram is read. Null while the page has no picture of it yet. */
  readonly imageUrl: string | null;
  /** The name of the file (`playFileName`). */
  readonly fileName: string;
};

// The bar has room for two words, so a failure shows as the button that tries again, and says
// what was not done to a screen reader.
export function PngAction({ className, imageUrl, fileName }: PngActionProps) {
  const [status, setStatus] = useState<"idle" | "exporting" | "failed">("idle");

  const exportPng = () => {
    if (imageUrl === null) return;
    setStatus("exporting");
    exportDiagramAsPng(imageUrl, fileName)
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
        disabled={imageUrl === null || status === "exporting"}
        aria-label={status === "failed" ? undefined : "Export PNG"}
        onClick={exportPng}
      >
        <DownloadIcon />
        {status === "failed" ? "Try again" : "PNG"}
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
  readonly follow: PublishedLinks["follow"];
};

// A link to the print layout, which is where the PDF is made.
export function PdfLink({ className, isMenuItem = false, printHref, follow }: PdfLinkProps) {
  return (
    <PageLink className={className} href={printHref} follow={follow}>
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
