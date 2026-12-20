import type { Play, PlaybookResponse, PublishedItem, PublishedTag, Tag } from "./api";

type PublishablePlay = {
  readonly id: string;
  readonly version: number;
  readonly tags: readonly PublishedTag[];
};

type Draft = {
  readonly plays: readonly Pick<Play, "id" | "version" | "hidden">[];
  readonly tags: readonly Pick<Tag, "id" | "name" | "color">[];
  readonly playTagIds: PlaybookResponse["playTagIds"];
};

/**
 * What a publish would take of a playbook as it is saved: the plays that are not hidden, in order,
 * each with its version and the tags it carries, as names and colors in the playbook's order.
 */
export function publishablePlays({ plays, tags, playTagIds }: Draft): PublishablePlay[] {
  return plays
    .filter((play) => !play.hidden)
    .map((play) => {
      const carried = playTagIds[play.id] ?? [];
      return {
        id: play.id,
        version: play.version,
        tags: tags
          .filter((tag) => carried.includes(tag.id))
          .map(({ name, color }) => ({ name, color })),
      };
    });
}

function hasSameTags(a: readonly PublishedTag[], b: readonly PublishedTag[]): boolean {
  return (
    a.length === b.length &&
    a.every((tag, index) => tag.name === b[index]?.name && tag.color === b[index]?.color)
  );
}

/**
 * Whether the plays differ from the snapshot the viewers see: nothing published yet, a play added,
 * deleted, hidden, or moved, a play saved since its image was rendered (its version differs from
 * the one recorded in the snapshot item), or a play whose tags are not the ones published. `plays`
 * are the plays a publish would take (publishablePlays).
 */
export function hasUnpublishedChanges(
  plays: readonly PublishablePlay[],
  snapshotItems: readonly Pick<PublishedItem, "playId" | "version" | "tags">[] | null,
): boolean {
  if (snapshotItems === null || snapshotItems.length !== plays.length) return true;
  return plays.some((play, index) => {
    const item = snapshotItems[index];
    return (
      item === undefined ||
      item.playId !== play.id ||
      item.version !== play.version ||
      !hasSameTags(item.tags, play.tags)
    );
  });
}
