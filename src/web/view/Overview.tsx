import { useLayoutEffect } from "react";
import type { PublishedTag } from "../../shared/api";
import { TagChip } from "../tags/TagChip";
import { imageUrl } from "./api";
import { describePlayCount, formatPublishedAt } from "./format";
import { openPlay, readOverviewScrollY } from "./playHash";
import type { NumberedItem } from "./ViewPage";

type OverviewProps = {
  readonly token: string;
  readonly title: string;
  readonly publishedAt: number;
  /** How many plays are published, whatever the filter shows of them. */
  readonly playCount: number;
  /** The plays to show: all of them, or the ones that carry every tag of the filter. */
  readonly items: readonly NumberedItem[];
  /** Every tag a published play carries. */
  readonly tags: readonly PublishedTag[];
  /** The names of the tags the plays are narrowed to. */
  readonly filter: readonly string[];
  readonly onFilterChange: (filter: readonly string[]) => void;
  readonly onImageError: () => void;
};

// The first screen: the playbook's title and every play as a numbered thumbnail. The plays are
// numbered because the coach ordered them and the print layout's table of contents uses the same
// numbers, so "play 7" means the same thing on the field and on paper. A filter by tag narrows
// the grid and leaves the numbers as they are.
export function Overview({
  token,
  title,
  publishedAt,
  playCount,
  items,
  tags,
  filter,
  onFilterChange,
  onImageError,
}: OverviewProps) {
  // Back from a play lands where the grid was left. The overview is unmounted while a play is open,
  // so the browser has nothing to restore by itself; the thumbnails keep their frames before the
  // images load, so the page is already tall enough when this runs.
  useLayoutEffect(() => {
    window.scrollTo(0, readOverviewScrollY());
  }, []);

  const toggle = (name: string) => {
    onFilterChange(
      filter.includes(name) ? filter.filter((other) => other !== name) : [...filter, name],
    );
  };

  return (
    <main>
      <header className="overview-header">
        <h1>{title}</h1>
        <p className="overview-meta">
          {describePlayCount(playCount)}, published {formatPublishedAt(publishedAt)}
        </p>
        <a className="overview-pdf" href={`/v/${token}/print`}>
          PDF
        </a>
      </header>
      {tags.length > 0 && (
        <fieldset className="overview-filter">
          <legend className="visually-hidden">Show the plays tagged</legend>
          {tags.map((tag) => (
            <button
              key={tag.name}
              type="button"
              className="tag tag-toggle"
              data-tag-color={tag.color}
              aria-pressed={filter.includes(tag.name)}
              onClick={() => toggle(tag.name)}
            >
              {tag.name}
            </button>
          ))}
          {filter.length > 0 && (
            <button
              type="button"
              className="overview-filter-clear"
              onClick={() => onFilterChange([])}
            >
              Show all {playCount}
            </button>
          )}
        </fieldset>
      )}
      {playCount === 0 && <p className="overview-empty">This playbook has no plays yet.</p>}
      {playCount > 0 && items.length === 0 && (
        <p className="overview-empty">No play carries every one of these tags.</p>
      )}
      {items.length > 0 && (
        <ol className="play-grid">
          {items.map(({ item, number }) => (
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
                  <span className="play-number">{number}</span>
                  <span className="play-card-title">{item.title}</span>
                </span>
                {item.tags.length > 0 && (
                  <span className="play-card-tags">
                    {item.tags.map((tag) => (
                      <TagChip key={tag.name} tag={tag} />
                    ))}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
