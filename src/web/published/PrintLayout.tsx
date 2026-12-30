import { useState } from "react";
import type { PublishedSnapshot } from "../../shared/api";
import { useMessages } from "../i18n/LocaleProvider";
import { TagChip } from "../tags/TagChip";
import { publishedMessages } from "./messages";
import type { PublishedLinks } from "./types";

type PrintLayoutProps = {
  readonly title: string;
  readonly snapshot: PublishedSnapshot;
  readonly links: PublishedLinks;
  readonly onImageError: () => void;
};

// The print layout: a cover with the table of contents, then one landscape page per play
// (PRD 3.7). On screen the pages are previewed as sheets; the browser's print dialog makes the PDF.
// The images are not lazy here: every page has to be loaded when the dialog opens. The button waits
// for them, since a dialog opened early prints the pages whose diagram has not arrived as blanks.
// An image that fails counts as arrived, so one broken diagram does not hold the others back.
export function PrintLayout({ title, snapshot, links, onImageError }: PrintLayoutProps) {
  const messages = useMessages(publishedMessages);
  const [settledCount, setSettledCount] = useState(0);
  const pendingCount = snapshot.items.length - settledCount;
  const settle = () => setSettledCount((count) => count + 1);

  return (
    <main className="print">
      <div className="print-toolbar">
        <a className="print-back" href={links.overviewHref}>
          {messages.print.back}
        </a>
        <button
          type="button"
          className="view-button"
          disabled={pendingCount > 0}
          onClick={() => window.print()}
        >
          {pendingCount > 0
            ? messages.print.loading(settledCount, snapshot.items.length)
            : messages.print.print}
        </button>
      </div>
      <section className="sheet sheet-cover" aria-label={messages.print.cover}>
        <h1>{title}</h1>
        <p className="sheet-cover-meta">
          {messages.publishedSummary(snapshot.items.length, snapshot.publishedAt)}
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
              src={links.imageUrl(item)}
              alt={messages.diagramOf(item.title)}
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
