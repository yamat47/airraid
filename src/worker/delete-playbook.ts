import { and, asc, eq, gte, isNotNull, lt } from "drizzle-orm";
import { playbooks } from "../../drizzle/schema";
import { DELETED_PLAYBOOK_RETENTION_MS } from "../shared/api";
import type { Db } from "./db";
import { deleteSnapshotImages } from "./publishing";

/**
 * Deletes a playbook with everything in it, for good. The foreign keys cascade, so the plays,
 * templates, memberships, links, and snapshots go with the row. The caller has checked that it may.
 */
export async function deletePlaybook(db: Db, bucket: R2Bucket, playbookId: string): Promise<void> {
  // The images go first: the rows are what finds them, so a failure after the rows were gone would
  // leave objects nothing points at, while a failure here leaves a playbook the owner can delete again.
  await deleteSnapshotImages(bucket, playbookId);
  await db.delete(playbooks).where(eq(playbooks.id, playbookId));
  // Once more: an upload that was let in before the rows went can have written its image after
  // the first sweep, and with the playbook gone nothing would ever delete it.
  await deleteSnapshotImages(bucket, playbookId);
}

/** The condition of a playbook that is deleted and can still be restored, at `now`. */
export function isRestorable(now: number) {
  return gte(playbooks.deletedAt, now - DELETED_PLAYBOOK_RETENTION_MS);
}

// A run removes this many playbooks at most. Each takes several calls to R2 and D1, and a run has
// a fixed number of them; what is left over goes with the next day's run.
const REMOVED_PER_RUN = 5;

/**
 * Removes the playbooks that were deleted longer ago than they can be restored, the longest
 * deleted first. Run once a day by the Worker's scheduled handler.
 */
export async function removeExpiredDeletedPlaybooks(
  db: Db,
  bucket: R2Bucket,
  now: number,
): Promise<void> {
  const expired = await db
    .select({ id: playbooks.id })
    .from(playbooks)
    .where(
      and(
        isNotNull(playbooks.deletedAt),
        lt(playbooks.deletedAt, now - DELETED_PLAYBOOK_RETENTION_MS),
      ),
    )
    .orderBy(asc(playbooks.deletedAt))
    .limit(REMOVED_PER_RUN);
  for (const { id } of expired) await deletePlaybook(db, bucket, id);
}
