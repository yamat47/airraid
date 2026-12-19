import { useLayoutEffect } from "react";
import type { ViewSnapshotResponse } from "../../shared/api";
import { imageUrl } from "./api";
import { describePlayCount, formatPublishedAt } from "./format";
import { openPlay, readOverviewScrollY } from "./playHash";

type OverviewProps = {
  readonly token: string;
  readonly title: string;
  readonly snapshot: NonNullable<ViewSnapshotResponse["snapshot"]>;
  readonly onImageError: () => void;
};

// The first screen: the playbook's title and every play as a numbered thumbnail. The plays are
// numbered because the coach ordered them and the print layout's table of contents uses the same
// numbers, so "play 7" means the same thing on the field and on paper.
export function Overview({ token, title, snapshot, onImageError }: OverviewProps) {
  // Back from a play lands where the grid was left. The overview is unmounted while a play is open,
  // so the browser has nothing to restore by itself; the thumbnails keep their frames before the
  // images load, so the page is already tall enough when this runs.
  useLayoutEffect(() => {
    window.scrollTo(0, readOverviewScrollY());
  }, []);

  return (
    <main>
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
                  // A click with a modifier asks the browser for a new tab or window, which the
                  // link's own address gives it.
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  openPlay(item.playId);
                }}
              >
                <span className="play-thumb">
                  <img src={imageUrl(token, item)} alt="" loading="lazy" onError={onImageError} />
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
