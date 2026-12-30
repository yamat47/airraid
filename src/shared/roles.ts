// The roles table of docs/prd.md 3.4. The Worker decides with it (src/worker/authorize.ts) and the
// editor hides the controls a role does not have, so both read the same table.

// A viewer is a coach who reads what is published of the playbook, as a player does, and is in
// it by name: the owner sees them among the coaches and can take them out again.
export const ROLES = ["owner", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

// What the owner makes of a coach who is in the playbook. Owner is not among them: a playbook has
// one owner, who hands it over ("transfer-playbook").
export const ASSIGNABLE_ROLES = ["editor", "viewer"] as const satisfies readonly Role[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const ACTIONS = [
  "view-playbook",
  "read-draft",
  "edit-plays",
  "publish",
  "manage-view-link",
  "manage-members",
  "transfer-playbook",
  "rename-playbook",
  "delete-playbook",
  "duplicate-playbook",
  "leave-playbook",
  "read-record",
] as const;
export type Action = (typeof ACTIONS)[number];

// "view-playbook" is not a row of the PRD table, where viewing is implied for every member. It is
// listed here so that reading a playbook goes through the same check as changing it.
export const ROLES_ALLOWED: Readonly<Record<Action, readonly Role[]>> = {
  "view-playbook": ["owner", "editor", "viewer"],
  // The plays as they are saved, with the hidden and the deleted ones, the tags, and the
  // templates. A viewer is kept to what was published.
  "read-draft": ["owner", "editor"],
  "edit-plays": ["owner", "editor"],
  publish: ["owner", "editor"],
  "manage-view-link": ["owner"],
  "manage-members": ["owner"],
  "transfer-playbook": ["owner"],
  "rename-playbook": ["owner"],
  "delete-playbook": ["owner"],
  // A copy is the caller's own to edit, which is more than a viewer was given.
  "duplicate-playbook": ["owner", "editor"],
  // The owner cannot leave: a playbook always has its owner, who hands it over first.
  "leave-playbook": ["editor", "viewer"],
  // The record says who did what, which is the owner's to ask.
  "read-record": ["owner"],
};

export function isRoleAllowed(role: Role, action: Action): boolean {
  return ROLES_ALLOWED[action].includes(role);
}
