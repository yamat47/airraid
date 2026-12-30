import type { Role } from "../../../shared/roles";

/** A role where it stands alone, as a value or a choice. Inside a sentence it is in lower case. */
export const ROLE_NAMES: Readonly<Record<Role, string>> = {
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
};
