import { useState } from "react";
import type { DeletedPlay, Play, Tag } from "../../../shared/api";
import { TagChip, TagSquare } from "../../tags/TagChip";
import { EyeOffIcon, FilterIcon, GripIcon, PlusIcon } from "../ui/icons";
import { usePopover } from "../ui/usePopover";
import { DeletedPlays } from "./DeletedPlays";
import { useDragReorder } from "./useDragReorder";

type PlayRailProps = {
  readonly plays: readonly Play[];
  /** The playbook's tags, and the tags each play carries, by play id. */
  readonly tags: readonly Tag[];
  readonly playTagIds: Readonly<Record<string, readonly string[]>>;
  readonly selectedPlayId: string | null;
  readonly onSelect: (playId: string) => void;
  /** A play is being added: a second click would add a second one. */
  readonly isAdding: boolean;
  readonly onAdd: () => void;
  /** Every play id in the new order. */
  readonly onReorder: (playIds: readonly string[]) => void;
  readonly deletedPlays: readonly DeletedPlay[];
  readonly onRestore: (play: DeletedPlay) => void;
  readonly onDeleteForever: (play: DeletedPlay) => void;
};

// The plays of the playbook, in order, and the deleted ones under them. A row is a title to open
// and a handle to drag; what is done to a play (its title, its tags, hiding it, deleting it) is on
// the play itself, next to the diagram. The numbers are the ones the players see, so a hidden
// play, which is not published, has none.
export function PlayRail({
  plays,
  tags,
  playTagIds,
  selectedPlayId,
  onSelect,
  isAdding,
  onAdd,
  onReorder,
  deletedPlays,
  onRestore,
  onDeleteForever,
}: PlayRailProps) {
  const reorder = useDragReorder({ ids: plays.map((play) => play.id), onReorder });
  const filterPopover = usePopover();
  // The tags the list is narrowed to: a play is shown when it carries every one of them. A tag
  // that was deleted since drops out by itself, since it is no longer among `tags`.
  const [filterTagIds, setFilterTagIds] = useState<readonly string[]>([]);
  const filterTags = tags.filter((tag) => filterTagIds.includes(tag.id));
  const isFiltering = filterTags.length > 0;
  const playsById = new Map(plays.map((play) => [play.id, play]));
  const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
  const matchesFilter = (play: Play) =>
    filterTags.every((tag) => (playTagIds[play.id] ?? []).includes(tag.id));
  const shownCount = plays.filter(matchesFilter).length;
  let publishedCount = 0;

  const toggleFilter = (tagId: string) => {
    setFilterTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  };

  // A new play carries no tag, so under a filter it would be added out of sight.
  const add = () => {
    setFilterTagIds([]);
    onAdd();
  };

  return (
    <nav className="play-rail" aria-label="Plays">
      <div className="play-rail-header">
        <h2>Plays</h2>
        {tags.length > 0 && (
          <>
            <button
              type="button"
              className="icon-button"
              aria-label="Filter by tag"
              aria-pressed={isFiltering}
              title="Filter by tag"
              {...filterPopover.triggerProps}
            >
              <FilterIcon />
            </button>
            <div className="popover tag-filter" {...filterPopover.popoverProps}>
              <ul className="tag-picker-list">
                {tags.map((tag) => (
                  <li key={tag.id} className="tag-picker-item">
                    <label className="tag-picker-choice">
                      <input
                        type="checkbox"
                        checked={filterTagIds.includes(tag.id)}
                        onChange={() => toggleFilter(tag.id)}
                      />
                      <TagSquare color={tag.color} />
                      <span className="tag-picker-name">{tag.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label="Add play"
          title="Add"
          disabled={isAdding}
          onClick={add}
        >
          <PlusIcon />
        </button>
      </div>
      {isFiltering && (
        <div className="play-rail-filter">
          <ul className="tag-list" aria-label="Filter">
            {filterTags.map((tag) => (
              <li key={tag.id}>
                <TagChip tag={tag} />
              </li>
            ))}
          </ul>
          <span className="muted">
            {shownCount} of {plays.length}
          </span>
          <button type="button" className="link-button" onClick={() => setFilterTagIds([])}>
            Clear
          </button>
        </div>
      )}
      {plays.length === 0 && <p className="muted play-rail-empty">No plays yet.</p>}
      {isFiltering && shownCount === 0 && (
        <p className="muted play-rail-empty">No play carries every tag of the filter.</p>
      )}
      <ol ref={reorder.listRef} className="play-list">
        {reorder.order.map((playId) => {
          const play = playsById.get(playId);
          if (play === undefined) return null;
          if (!play.hidden) publishedCount += 1;
          if (!matchesFilter(play)) return null;
          const isSelected = play.id === selectedPlayId;
          const className = [
            "play-item",
            isSelected ? "play-item-selected" : "",
            play.hidden ? "play-item-hidden" : "",
            play.id === reorder.draggingId ? "play-item-dragging" : "",
          ]
            .join(" ")
            .trim();
          const carried = (playTagIds[play.id] ?? []).flatMap((tagId) => {
            const tag = tagsById.get(tagId);
            return tag === undefined ? [] : [tag];
          });
          return (
            <li key={play.id} data-row-id={play.id} className={className}>
              <button
                type="button"
                className="play-item-title"
                aria-current={isSelected ? "true" : undefined}
                title={carried.map((tag) => tag.name).join(", ") || undefined}
                onClick={() => onSelect(play.id)}
              >
                <span className="play-item-number">
                  {play.hidden ? <EyeOffIcon size={12} /> : publishedCount}
                </span>
                <span className="play-item-text">{play.title}</span>
                {play.hidden && <span className="visually-hidden">(hidden)</span>}
                {carried.length > 0 && (
                  <span className="play-item-tags">
                    {carried.map((tag) => (
                      <TagSquare key={tag.id} color={tag.color} />
                    ))}
                  </span>
                )}
              </button>
              {/* A place among the plays that are out of sight cannot be dragged to, so the order
                  is changed with the whole list in view. */}
              {!isFiltering && (
                <button
                  type="button"
                  className="play-item-handle"
                  aria-label={`Move ${play.title}`}
                  title="Drag to reorder"
                  {...reorder.handleProps(play.id, play.title)}
                >
                  <GripIcon />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <p className="visually-hidden" role="status">
        {reorder.announcement}
      </p>
      <DeletedPlays
        deletedPlays={deletedPlays}
        onRestore={onRestore}
        onDeleteForever={onDeleteForever}
      />
    </nav>
  );
}
