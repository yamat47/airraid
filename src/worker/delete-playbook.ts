import { eq } from "drizzle-orm";
import { playbooks } from "../../drizzle/schema";
import type { Db } from "./db";
import { deleteSnapshotImages } from "./publishing";

/**
 * Deletes a playbook with everything in it. The foreign keys cascade, so the plays, templates,
 * memberships, links, and snapshots go with the row. The caller has checked that it may.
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
