// The operator's API under /api/admin ("The operator's pages" in docs/design.md), shared by the
// Worker that serves it and the pages under /admin. Nothing here carries what a coach wrote into a
// playbook: no title, and nothing of a play, a template, or a tag. A playbook goes by its code.

import { z } from "zod";
import { UNLOCK_PASSWORD_MAX_LENGTH } from "./api";
import type { Role } from "./roles";

// Under the 100 parameters a D1 statement binds: the Worker looks the rows of a page up by id.
export const ADMIN_PAGE_SIZE = 50;
const ADMIN_QUERY_MAX_LENGTH = 500;

export const UnlockAdminRequest = z.object({
  password: z.string().min(1).max(UNLOCK_PASSWORD_MAX_LENGTH),
});
export type UnlockAdminRequest = z.infer<typeof UnlockAdminRequest>;

// What is searched for travels in the body and not in the address, which the request logs keep:
// it is an email address, or the address of a link that opens a playbook.
export const SearchAdminRequest = z.object({
  query: z.string().trim().max(ADMIN_QUERY_MAX_LENGTH).default(""),
  page: z.number().int().min(1).default(1),
});
export type SearchAdminRequest = z.input<typeof SearchAdminRequest>;

export type AdminOverviewResponse = {
  readonly accounts: number;
  readonly accountsLast30Days: number;
  readonly playbooks: number;
  readonly publishedPlaybooks: number;
};

export type AdminAccount = {
  readonly id: string;
  readonly name: string;
  readonly handle: string | null;
  readonly email: string;
  readonly createdAt: number;
  /**
   * When a session of the account was last renewed, which Better Auth does once a day while the
   * account is in use. Null when it has no session.
   */
  readonly lastSeenAt: number | null;
  readonly ownedPlaybooks: number;
  readonly joinedPlaybooks: number;
};

export type AdminAccountsResponse = {
  /** One page of ADMIN_PAGE_SIZE, the newest account first. */
  readonly accounts: readonly AdminAccount[];
  /** How many accounts match, on every page together. */
  readonly total: number;
};

export type AdminAccountPlaybook = {
  readonly id: string;
  readonly code: string | null;
  readonly role: Role;
  readonly joinedAt: number;
};

export type AdminAccountResponse = {
  readonly account: AdminAccount;
  readonly providers: readonly string[];
  /** The playbooks the account is in, in the order it came into them. */
  readonly playbooks: readonly AdminAccountPlaybook[];
};

// Whether the players' link is on, and whether it asks for a password. The link itself is not
// part of the answer: with it the operator could open the playbook.
export const ADMIN_VIEW_LINK_STATES = ["off", "open", "password"] as const;
export type AdminViewLinkState = (typeof ADMIN_VIEW_LINK_STATES)[number];

export type AdminPlaybook = {
  readonly id: string;
  readonly code: string | null;
  readonly owner: {
    readonly id: string;
    readonly name: string;
    readonly handle: string | null;
  };
  readonly members: number;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly publishedAt: number | null;
  readonly viewLink: AdminViewLinkState;
  readonly hasInviteLink: boolean;
};

export type AdminPlaybooksResponse = {
  /** One page of ADMIN_PAGE_SIZE, the most recently updated playbook first. */
  readonly playbooks: readonly AdminPlaybook[];
  readonly total: number;
};

export type AdminPlaybookMember = {
  readonly userId: string;
  readonly name: string;
  readonly handle: string | null;
  readonly role: Role;
  readonly joinedAt: number;
};

export type AdminPlaybookResponse = {
  readonly playbook: AdminPlaybook;
  /** The owner first, then the editors in the order they joined. */
  readonly members: readonly AdminPlaybookMember[];
};
