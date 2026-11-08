import type { ViewSnapshotResponse } from "../../shared/api";
import { imageUrl } from "./api";
import { describePlayCount, formatPublishedAt } from "./format";
import { openPlay } from "./playHash";

type OverviewProps = {
  readonly token: string;
  readonly title: string;
  readonly snapshot: NonNullable<ViewSnapshotResponse["snapshot"]>;
};

// The first screen: the playbook's title and every play as a numbered thumbnail. The plays are
// numbered because the coach ordered them and the print layout's table of contents uses the same
// numbers, so "play 7" means the same thing on the field and on paper.
export function Overview({ token, title, snapshot }: OverviewProps) {
  return (
    <main className="overview">
      <header className="overview-header">
        <h1>{title}</h1>
        <p className="overview-meta">
          {describePlayCount(snapshot.items.length)}, published{" "}
          {formatPublishedAt(snapshot.publishedAt)}
        </p>
        <a className="overview-pdf" href={`/v/${token}/print`}>
          PDF
        </a>
      </header>
      {snapshot.items.length === 0 ? (
        <p className="overview-empty">This playbook has no plays yet.</p>
      ) : (
        <ol className="play-grid">
          {snapshot.items.map((item, index) => (
            <li key={item.playId}>
              <a
                className="play-card"
                href={`#${encodeURIComponent(item.playId)}`}
                onClick={(event) => {
                  event.preventDefault();
                  openPlay(item.playId);
                }}
              >
                <span className="play-thumb">
                  <img src={imageUrl(token, item.playId)} alt="" loading="lazy" />
                </span>
                <span className="play-card-label">
                  <span className="play-number">{index + 1}</span>
                  <span className="play-card-title">{item.title}</span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
