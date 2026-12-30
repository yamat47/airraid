import { and, eq, isNull } from "drizzle-orm";
import { memberships, playbooks } from "../../drizzle/schema";
import { type Action, isOpenInSuspendedPlaybook, isRoleAllowed, type Role } from "../shared/roles";
import type { Db } from "./db";
import { apiError } from "./request";

type AuthorizeOptions = {
  readonly userId: string;
  readonly playbookId: string;
  readonly action: Action;
};

/**
 * Resolves the caller's membership role for the playbook and checks it against the roles table.
 * Returns the role when the action is allowed and throws the API error otherwise: 404 when the caller
 * is not a member (whether the playbook exists is not theirs to learn), 403 when their role lacks
 * the action. A deleted playbook answers 404 to its members too, the owner included: nothing is
 * read from it or written to it until it is restored. A suspended playbook answers 403
 * `playbook_suspended` to what would change, share, or copy it, whatever the role. A caller who is
 * not signed in never reaches this function (requireSession answers 401).
 */
export async function authorize(
  db: Db,
  { userId, playbookId, action }: AuthorizeOptions,
): Promise<Role> {
  const [membership] = await db
    .select({ role: memberships.role, suspendedAt: playbooks.suspendedAt })
    .from(memberships)
    .innerJoin(playbooks, eq(memberships.playbookId, playbooks.id))
    .where(
      and(
        eq(memberships.playbookId, playbookId),
        eq(memberships.userId, userId),
        isNull(playbooks.deletedAt),
      ),
    );
  if (membership === undefined) throw apiError(404, "not_found");
  if (!isRoleAllowed(membership.role, action)) throw apiError(403, "forbidden");
  if (membership.suspendedAt !== null && !isOpenInSuspendedPlaybook(action)) {
    throw apiError(403, "playbook_suspended");
  }
  return membership.role;
}
