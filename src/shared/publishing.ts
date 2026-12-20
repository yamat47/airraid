import type { PublishedItem, PublishedTag } from "./api";

type PublishablePlay = {
  readonly id: string;
  readonly version: number;
  readonly tags: readonly PublishedTag[];
};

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
 * are the plays a publish would take, in order: the ones in the playbook that are not hidden.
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
