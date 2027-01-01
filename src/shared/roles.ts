// The roles table of docs/prd.md 3.4. The Worker decides with it (src/worker/authorize.ts) and the
// editor hides the controls a role does not have, so both read the same table.

// Everyone who is in a playbook edits it. Viewing takes no role and no account: it is by the view
// link. A playbook has one owner, who hands it over ("transfer-playbook"), and whoever joins
// through the invite link is an editor.
export const ROLES = ["owner", "editor"] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = [
  "view-playbook",
  "edit-plays",
  "publish",
  "manage-view-link",
  "manage-play-links",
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
  "view-playbook": ["owner", "editor"],
  "edit-plays": ["owner", "editor"],
  publish: ["owner", "editor"],
  "manage-view-link": ["owner"],
  // A play link shows a play to anyone, which is the owner's to decide, like the view link.
  "manage-play-links": ["owner"],
  "manage-members": ["owner"],
  "transfer-playbook": ["owner"],
  "rename-playbook": ["owner"],
  "delete-playbook": ["owner"],
  "duplicate-playbook": ["owner", "editor"],
  // The owner cannot leave: a playbook always has its owner, who hands it over first.
  "leave-playbook": ["editor"],
  // The record says who did what, which is the owner's to ask.
  "read-record": ["owner"],
};

export function isRoleAllowed(role: Role, action: Action): boolean {
  return ROLES_ALLOWED[action].includes(role);
}

// What a role keeps in a playbook the operator suspended: reading it, and getting out of it.
// Nothing that changes it, shares it, or copies it, since a copy would be the same playbook
// without the suspension.
const ACTIONS_IN_SUSPENDED_PLAYBOOK: readonly Action[] = [
  "view-playbook",
  "read-record",
  "leave-playbook",
  "delete-playbook",
];

export function isOpenInSuspendedPlaybook(action: Action): boolean {
  return ACTIONS_IN_SUSPENDED_PLAYBOOK.includes(action);
}

/** Whether `role` may do `action` in a playbook that is suspended or not. */
export function isAllowedIn(
  playbook: { readonly suspendedAt: number | null },
  role: Role,
  action: Action,
): boolean {
  return (
    isRoleAllowed(role, action) &&
    (playbook.suspendedAt === null || isOpenInSuspendedPlaybook(action))
  );
}

// Where a playbook is open. In the service it is a row in D1 with members and links. The sample
// (docs/design.md, "The sample") is a playbook in the memory of a visitor's page, which nobody
// else can reach: there is nobody to share it with, and a link to it would lead nowhere.
export const PLACES = ["service", "sample"] as const;
export type Place = (typeof PLACES)[number];

// What the sample leaves open of what its owner may do. A row per action, so that a new action
// does not compile until it is decided for the sample too. What is closed is everything that
// reaches someone else or outlives the page: sharing, the members, and the playbook as an entry
// of a list (its name, a copy, its deletion). Drawing and publishing are open, and happen in the
// visitor's page alone. The screens read this table (`usePlaybookPlace`); the sample's API is the
// visitor's own and has nothing to refuse.
const OPEN_IN_SAMPLE: Readonly<Record<Action, boolean>> = {
  "view-playbook": true,
  "edit-plays": true,
  publish: true,
  "manage-view-link": false,
  "manage-play-links": false,
  "manage-members": false,
  "transfer-playbook": false,
  "rename-playbook": false,
  "delete-playbook": false,
  "duplicate-playbook": false,
  "leave-playbook": false,
  "read-record": true,
};

/** Whether `action` can be done at all where the playbook is open, whatever the role. */
export function isOpenIn(place: Place, action: Action): boolean {
  return place === "service" || OPEN_IN_SAMPLE[action];
}
