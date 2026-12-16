import type { SnapshotSummaryItem } from "./api";

type VersionedPlay = {
  readonly id: string;
  readonly version: number;
};

/**
 * Whether the plays differ from the snapshot the viewers see: nothing published yet, a play added,
 * deleted, or moved, or a play saved since its image was rendered (its version differs from the
 * one recorded in the snapshot item). The editor shows the indicator from this, and the publish
 * plan renders the plays this would flag.
 */
export function hasUnpublishedChanges(
  plays: readonly VersionedPlay[],
  snapshotItems: readonly SnapshotSummaryItem[] | null,
): boolean {
  if (snapshotItems === null || snapshotItems.length !== plays.length) return true;
  return plays.some((play, index) => {
    const item = snapshotItems[index];
    return item === undefined || item.playId !== play.id || item.version !== play.version;
  });
}
