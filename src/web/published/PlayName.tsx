import type { PublishedTag } from "../../shared/api";
import { TagChip } from "../tags/TagChip";

type PlayNameProps = {
  /** The number the play has among the plays. The page of a play link has one play and no number. */
  readonly number?: number | undefined;
  readonly title: string;
  readonly tags: readonly PublishedTag[];
  /** The level of the title: the page's first heading, or the one under the page's own. */
  readonly level: "h1" | "h2";
};

// The name a play is headed by, over its diagram and its note: the number, the title, and the
// tags. The title is the largest text of the screen and is never cut: a long one takes a second
// line.
export function PlayName({ number, title, tags, level: Title }: PlayNameProps) {
  return (
    <div className="play-header">
      <div className="play-head-name">
        {number !== undefined && <span className="play-head-number">{number}</span>}
        <Title className="play-head-title">{title}</Title>
      </div>
      {tags.length > 0 && (
        <ul className="tag-list play-tags" aria-label="Play tags">
          {tags.map((tag) => (
            <li key={tag.name}>
              <TagChip tag={tag} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
