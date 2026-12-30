import { and, eq, exists, sql } from "drizzle-orm";
import { memberships, playbooks } from "../../drizzle/schema";
import type { Db } from "./db";

type TransferPlaybookOptions = {
  readonly playbookId: string;
  readonly fromUserId: string;
  /** Has to be in the playbook already. */
  readonly toUserId: string;
};

/**
 * Makes another member the owner of a playbook, and its owner an editor. The other members keep
 * their roles. Answers false, and changes nothing, when `fromUserId` does not own it or `toUserId`
 * is not in it.
 */
export async function transferPlaybook(
  db: Db,
  { playbookId, fromUserId, toUserId }: TransferPlaybookOptions,
): Promise<boolean> {
  // The conditions are in the update and not in a lookup before it: a member who leaves, or a
  // second transfer, in between would leave a playbook whose owner is not in it. The roles are
  // then written from the owner the row has, so the two tables agree whichever way it went.
  const [transferred] = await db.batch([
    db
      .update(playbooks)
      .set({ ownerId: toUserId })
      .where(
        and(
          eq(playbooks.id, playbookId),
          eq(playbooks.ownerId, fromUserId),
          exists(
            db
              .select({ userId: memberships.userId })
              .from(memberships)
              .where(and(eq(memberships.playbookId, playbookId), eq(memberships.userId, toUserId))),
          ),
        ),
      )
      .returning({ id: playbooks.id }),
    db
      .update(memberships)
      .set({
        role: sql`case when ${memberships.userId} = (select ${playbooks.ownerId} from ${playbooks} where ${playbooks.id} = ${playbookId}) then 'owner' when ${memberships.role} = 'owner' then 'editor' else ${memberships.role} end`,
      })
      .where(eq(memberships.playbookId, playbookId)),
  ]);
  return transferred.length > 0;
}
