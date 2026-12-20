import { useState } from "react";
import type { ViewSnapshotResponse } from "../../shared/api";
import { TagChip } from "../tags/TagChip";
import { imageUrl } from "./api";
import { describePlayCount, formatPublishedAt } from "./format";

type PrintLayoutProps = {
  readonly token: string;
  readonly title: string;
  readonly snapshot: NonNullable<ViewSnapshotResponse["snapshot"]>;
  readonly onImageError: () => void;
};

// /v/<token>/print: a cover with the table of contents, then one landscape page per play
// (PRD 3.6). On screen the pages are previewed as sheets; the browser's print dialog makes the PDF.
// The images are not lazy here: every page has to be loaded when the dialog opens. The button waits
// for them, since a dialog opened early prints the pages whose diagram has not arrived as blanks.
// An image that fails counts as arrived, so one broken diagram does not hold the others back.
export function PrintLayout({ token, title, snapshot, onImageError }: PrintLayoutProps) {
  const [settledCount, setSettledCount] = useState(0);
  const pendingCount = snapshot.items.length - settledCount;
  const settle = () => setSettledCount((count) => count + 1);

  return (
    <main className="print">
      <div className="print-toolbar">
        <a className="print-back" href={`/v/${token}`}>
          Back to the playbook
        </a>
        <button
          type="button"
          className="view-button"
          disabled={pendingCount > 0}
          onClick={() => window.print()}
        >
          {pendingCount > 0
            ? `Loading ${settledCount} of ${snapshot.items.length} diagrams`
            : "Print / Save as PDF"}
        </button>
      </div>
      <section className="sheet sheet-cover" aria-label="Cover">
        <h1>{title}</h1>
        <p className="sheet-cover-meta">
          {describePlayCount(snapshot.items.length)}, published{" "}
          {formatPublishedAt(snapshot.publishedAt)}
        </p>
        <ol className="sheet-toc">
          {snapshot.items.map((item, index) => (
            <li key={item.playId}>
              <span className="play-number">{index + 1}</span>
              <span>{item.title}</span>
            </li>
          ))}
        </ol>
      </section>
      {snapshot.items.map((item, index) => (
        <section key={item.playId} className="sheet sheet-play" aria-label={item.title}>
          <h2>
            <span className="play-number">{index + 1}</span>
            {item.title}
            {item.tags.map((tag) => (
              <TagChip key={tag.name} tag={tag} />
            ))}
          </h2>
          <div className="sheet-play-body">
            <img
              src={imageUrl(token, item)}
              alt={`Diagram of ${item.title}`}
              onLoad={settle}
              onError={() => {
                settle();
                onImageError();
              }}
            />
            {item.notes.trim() !== "" && <p className="sheet-play-notes">{item.notes}</p>}
          </div>
        </section>
      ))}
    </main>
  );
}
