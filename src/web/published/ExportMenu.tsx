import { useState } from "react";
import { thenRecord } from "../usage/usage";
import { usePopover } from "../usePopover";
import { exportDiagramAsPng, playFileName } from "./exportPng";
import { PageLink } from "./PageLink";
import type { NumberedItem, PublishedLinks } from "./types";

type ExportMenuProps = {
  /** The class of the button that opens the menu, which each page draws as its own controls. */
  readonly className: string;
  readonly playbookTitle: string;
  /** The print layout, which is where the PDF is made. */
  readonly printHref: string;
  /** Null while the page is still reading the images, when there is nothing to export yet. */
  readonly links: PublishedLinks | null;
  /** The play on the screen, or null on the overview. */
  readonly openPlay: NumberedItem | null;
};

// The published playbook as files: the whole of it as a PDF, and the diagram of the open play as
// a PNG. The PNG is of one play because it is what a user posts or pastes somewhere, one at a time.
export function ExportMenu({
  className,
  playbookTitle,
  printHref,
  links,
  openPlay,
}: ExportMenuProps) {
  const menu = usePopover({ align: "end" });

  return (
    <>
      <button type="button" className={className} disabled={links === null} {...menu.triggerProps}>
        Export
      </button>
      <div className="popover menu" {...menu.popoverProps}>
        {links !== null && (
          <>
            <PageLink className="menu-item" href={printHref} links={links}>
              PDF
              <span className="menu-item-note">The whole playbook</span>
            </PageLink>
            {openPlay === null ? (
              <button type="button" className="menu-item" disabled>
                PNG
                <span className="menu-item-note">Open a play to export its diagram</span>
              </button>
            ) : (
              // Mounted while the menu is open and keyed by the play, so that a failure is not
              // still written there at the next opening or under another play.
              menu.isOpen && (
                <PngItem
                  key={openPlay.item.playId}
                  imageUrl={links.imageUrl(openPlay.item)}
                  fileName={playFileName(playbookTitle, openPlay.number, openPlay.item.title)}
                  onExported={menu.close}
                />
              )
            )}
          </>
        )}
      </div>
    </>
  );
}

type PngItemProps = {
  readonly imageUrl: string;
  readonly fileName: string;
  readonly onExported: () => void;
};

function PngItem({ imageUrl, fileName, onExported }: PngItemProps) {
  const [status, setStatus] = useState<"idle" | "exporting" | "failed">("idle");

  const exportPng = () => {
    setStatus("exporting");
    exportDiagramAsPng(imageUrl, fileName)
      .then(thenRecord({ name: "png_exported" }))
      .then(onExported, (error: unknown) => {
        setStatus("failed");
        // To the error tracker, which listens on the window: the view page loads it beside the
        // page and this module must not pull it in.
        reportError(error);
      });
  };

  return (
    <button
      type="button"
      className="menu-item"
      disabled={status === "exporting"}
      onClick={exportPng}
    >
      PNG
      {status === "failed" ? (
        <span className="menu-item-note menu-item-note-error" role="alert">
          Couldn't export the diagram. Try again.
        </span>
      ) : (
        <span className="menu-item-note">
          {status === "exporting" ? "Exporting…" : "This play's diagram"}
        </span>
      )}
    </button>
  );
}
