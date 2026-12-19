import { eq } from "drizzle-orm";
import { playbooks } from "../../drizzle/schema";
import type { Db } from "./db";

// Moves the time the playbook list sorts by and shows as "Updated". A playbook is its plays, so
// every write to one of them is a change to the playbook, not only a rename. Returned unawaited so
// that a route can put it in the batch of the write it belongs to.
export function touchPlaybook(db: Db, playbookId: string, at: number) {
  return db.update(playbooks).set({ updatedAt: at }).where(eq(playbooks.id, playbookId));
}
