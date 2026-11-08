// The roles table of docs/prd.md 3.3. The Worker decides with it (src/worker/authorize.ts) and the
// editor hides the controls a role does not have, so both read the same table.

export const ROLES = ["owner", "editor"] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = [
  "edit-plays",
  "publish",
  "manage-view-link",
  "manage-members",
  "delete-playbook",
] as const;
export type Action = (typeof ACTIONS)[number];

export const ROLES_ALLOWED: Readonly<Record<Action, readonly Role[]>> = {
  "edit-plays": ["owner", "editor"],
  publish: ["owner", "editor"],
  "manage-view-link": ["owner"],
  "manage-members": ["owner"],
  "delete-playbook": ["owner"],
};
