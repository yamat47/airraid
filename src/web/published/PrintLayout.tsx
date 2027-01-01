import { useState } from "react";
import type { PublishedSnapshot } from "../../shared/api";
import { TagChip } from "../tags/TagChip";
import { recordUsage } from "../usage/usage";
import { describePlayCount, formatDayInFull } from "./format";
import { MadeWith } from "./MadeWith";
import { Notes } from "./Notes";
import { PageLink } from "./PageLink";
import { isPaper, PAPER_NAMES, PAPERS, type Paper, readPaper, storePaper } from "./paper";
import type { PublishedLinks } from "./types";

type PrintLayoutProps = {
  readonly title: string;
  readonly snapshot: PublishedSnapshot;
  readonly links: PublishedLinks;
  readonly onImageError: () => void;
};

// A text as a CSS string. "<" is escaped as well, so that no title closes the style element.
function cssString(text: string): string {
  const escaped = text.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\a ").replace(/</g, "\\3c ");
  return `"${escaped}"`;
}

// The print layout: a cover that shows every play as a small diagram, then one upright page per
// play (PRD 3.7). On screen the pages are previewed as sheets; the browser's print dialog makes
// the PDF. The images are not lazy here: every page has to be loaded when the dialog opens. The
// button waits for them, since a dialog opened early prints the pages whose diagram has not
// arrived as blanks. An image that fails counts as arrived, so one broken diagram does not hold
// the others back. The diagrams of the cover are the same images and are not counted again.
//
// The pages are A4 or Letter, whichever the reader prints on (paper.ts). The sheets on the screen
// take the proportions of the chosen paper, and the print dialog is told its size.
export function PrintLayout({ title, snapshot, links, onImageError }: PrintLayoutProps) {
  const [settledCount, setSettledCount] = useState(0);
  const [paper, setPaper] = useState<Paper>(readPaper);
  const pendingCount = snapshot.items.length - settledCount;
  const settle = () => setSettledCount((count) => count + 1);

  return (
    <main className="print" data-paper={paper}>
      {/* What the stylesheet cannot say of the paper (published.css has the rest): its size, which
          is chosen here, and the playbook's title in the margin of every page after the cover,
          which is only known here. The cover's margin is emptied again after it: Chromium lets
          the later of two page rules win whichever is the more specific, and the stylesheet's
          rule for the first page comes before this one. */}
      <style>{`@page { size: ${PAPERS[paper].size} portrait; @bottom-left { content: ${cssString(title)}; } } @page :first { @bottom-left { content: none; } }`}</style>
      <div className="print-toolbar">
        <PageLink className="print-back" href={links.overviewHref} links={links}>
          Back to the playbook
        </PageLink>
        <label className="print-paper">
          Paper
          <select
            value={paper}
            onChange={(event) => {
              const chosen = event.target.value;
              if (!isPaper(chosen)) return;
              setPaper(chosen);
              storePaper(chosen);
            }}
          >
            {PAPER_NAMES.map((name) => (
              <option key={name} value={name}>
                {PAPERS[name].label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="view-button"
          disabled={pendingCount > 0}
          onClick={() => {
            recordUsage({ name: "print_started" });
            window.print();
          }}
        >
          {pendingCount > 0
            ? `Loading diagrams (${settledCount} of ${snapshot.items.length})…`
            : "Print or save as PDF"}
        </button>
      </div>
      <section className="sheet sheet-cover" aria-label="Cover">
        <header className="sheet-cover-head">
          <p className="sheet-kicker">Playbook</p>
          <h1>{title}</h1>
          <p className="sheet-cover-meta">
            {describePlayCount(snapshot.items.length)}
            <span aria-hidden="true"> / </span>
            Published {formatDayInFull(snapshot.publishedAt)}
          </p>
        </header>
        <ol className="sheet-index">
          {snapshot.items.map((item, index) => (
            <li key={item.playId}>
              <span className="sheet-index-thumb">
                <img src={links.imageUrl(item)} alt="" />
              </span>
              <span className="sheet-index-label">
                <span className="sheet-index-number">{index + 1}</span>
                <span className="sheet-index-title">{item.title}</span>
              </span>
            </li>
          ))}
        </ol>
        <footer className="sheet-cover-foot">
          <MadeWith from="pdf" />
        </footer>
      </section>
      {snapshot.items.map((item, index) => (
        <section key={item.playId} className="sheet sheet-play" aria-label={item.title}>
          <header className="sheet-play-head">
            <span className="sheet-play-number">{index + 1}</span>
            <h2>{item.title}</h2>
            {item.tags.length > 0 && (
              <span className="sheet-play-tags">
                {item.tags.map((tag) => (
                  <TagChip key={tag.name} tag={tag} />
                ))}
              </span>
            )}
          </header>
          <img
            className="sheet-play-diagram"
            src={links.imageUrl(item)}
            alt={`Diagram of ${item.title}`}
            onLoad={settle}
            onError={() => {
              settle();
              onImageError();
            }}
          />
          {item.notes.trim() !== "" && <Notes className="sheet-play-notes" text={item.notes} />}
        </section>
      ))}
    </main>
  );
}
