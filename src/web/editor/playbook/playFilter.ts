import type { Play, Tag } from "../../../shared/api";

type FilteredPlays = {
  readonly plays: readonly Play[];
  /** The playbook's tags, and the tags each play carries, by play id. */
  readonly tags: readonly Tag[];
  readonly playTagIds: Readonly<Record<string, readonly string[]>>;
  /** The tags the list is narrowed to. */
  readonly filterTagIds: readonly string[];
};

/**
 * The tags the list is narrowed to, as the playbook has them. A tag that was deleted since drops
 * out of the filter by itself, since it is no longer among `tags`.
 */
export function tagsOfFilter({
  tags,
  filterTagIds,
}: Pick<FilteredPlays, "tags" | "filterTagIds">): readonly Tag[] {
  return tags.filter((tag) => filterTagIds.includes(tag.id));
}

/** The plays the list shows, in its order: a play is shown when it carries every tag of the filter. */
export function playsUnderFilter({
  plays,
  tags,
  playTagIds,
  filterTagIds,
}: FilteredPlays): readonly Play[] {
  const filterTags = tagsOfFilter({ tags, filterTagIds });
  return plays.filter((play) =>
    filterTags.every((tag) => (playTagIds[play.id] ?? []).includes(tag.id)),
  );
}
