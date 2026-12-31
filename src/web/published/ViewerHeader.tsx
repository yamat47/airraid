import type { PublishedSnapshot } from "../../shared/api";
import { describePlayCount, formatDay } from "./format";
import { PageLink } from "./PageLink";
import type { PublishedLinks } from "./types";

type ViewerHeaderProps = {
  readonly title: string;
  readonly snapshot: PublishedSnapshot;
  readonly printHref: string;
  readonly links: PublishedLinks;
};

// What stands above the overview for a viewer: the playbook's title as the page's heading, how
// much is published and when, and the print layout. The editor's View has the title and the PDF
// in its own header instead.
export function ViewerHeader({ title, snapshot, printHref, links }: ViewerHeaderProps) {
  return (
    <header className="overview-header">
      <h1>{title}</h1>
      <p className="overview-meta">
        {describePlayCount(snapshot.items.length)}, published {formatDay(snapshot.publishedAt)}
      </p>
      <PageLink className="overview-pdf" href={printHref} links={links}>
        PDF
      </PageLink>
    </header>
  );
}
