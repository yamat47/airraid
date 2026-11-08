import { type Action, ROLES_ALLOWED, type Role } from "../shared/roles";

/**
 * Whether a member with `role` may perform `action` on a playbook. `null` is a signed-in user who
 * is not a member, and a user who is not signed in never reaches this function.
 *
 * The membership lookup (user and playbook to role) arrives with the accounts work in Phase 2 of
 * docs/plans/todo.md; until then every handler that needs it passes the role in.
 */
export function authorize(role: Role | null, action: Action): boolean {
  if (role === null) return false;
  return ROLES_ALLOWED[action].includes(role);
}
