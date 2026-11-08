import { and, eq } from "drizzle-orm";
import { memberships } from "../../drizzle/schema";
import { type Action, isRoleAllowed, type Role } from "../shared/roles";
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
 * the action. A caller who is not signed in never reaches this function (requireSession answers 401).
 */
export async function authorize(
  db: Db,
  { userId, playbookId, action }: AuthorizeOptions,
): Promise<Role> {
  const membership = await db.query.memberships.findFirst({
    columns: { role: true },
    where: and(eq(memberships.playbookId, playbookId), eq(memberships.userId, userId)),
  });
  if (membership === undefined) throw apiError(404, "not_found");
  if (!isRoleAllowed(membership.role, action)) throw apiError(403, "forbidden");
  return membership.role;
}
