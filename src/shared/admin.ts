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
  readonly suspendedAccounts: number;
  readonly playbooks: number;
  readonly publishedPlaybooks: number;
  readonly suspendedPlaybooks: number;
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
  /** When the operator suspended the account; null for one that is not. */
  readonly suspendedAt: number | null;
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
  readonly deletedAt: number | null;
  readonly suspendedAt: number | null;
};

export type AdminAccountResponse = {
  readonly account: AdminAccount;
  readonly providers: readonly string[];
  /** The playbooks the account is in, in the order it came into them. */
  readonly playbooks: readonly AdminAccountPlaybook[];
  /** What the operator did to the account, the latest first, ADMIN_PAGE_SIZE at most. */
  readonly actions: readonly AdminAction[];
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
  /** Whether a link is on in the playbook's settings. While the playbook is deleted or suspended the link does not open, whatever this says. */
  readonly viewLink: AdminViewLinkState;
  readonly hasInviteLink: boolean;
  /** When its owner deleted the playbook, which then stays 30 days to be restored; null for one in use. */
  readonly deletedAt: number | null;
  /** When the operator suspended the playbook; null for one that is not. */
  readonly suspendedAt: number | null;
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
  /** The owner first, then the other coaches in the order they joined. */
  readonly members: readonly AdminPlaybookMember[];
  /** What the operator did to the playbook, the latest first, ADMIN_PAGE_SIZE at most. */
  readonly actions: readonly AdminAction[];
};

// What the operator can do for an inquiry. Each one is recorded with its reason (AdminAction).
export const ADMIN_ACTIONS = [
  "sign-out-account",
  "delete-account",
  "transfer-playbook",
  "add-member",
  "remove-member",
  "revoke-invite-link",
  "revoke-view-link",
  "delete-playbook",
  "suspend-account",
  "lift-account-suspension",
  "suspend-playbook",
  "lift-playbook-suspension",
] as const;
export type AdminActionName = (typeof ADMIN_ACTIONS)[number];

export const ADMIN_REASON_MAX_LENGTH = 500;
// Why the operator does it, in their own words: the inquiry it answers, or the term it enforces.
// The terms promise the reason of a deletion on request, and the record is where it is kept.
const Reason = z.string().trim().min(1).max(ADMIN_REASON_MAX_LENGTH);

export const AdminActionRequest = z.object({ reason: Reason });
export type AdminActionRequest = z.infer<typeof AdminActionRequest>;

// `playbookIds` are the playbooks the operator was shown as going with the account. One the
// account came to own since is not deleted unseen (409 `playbooks_changed`).
export const DeleteAdminAccountRequest = z.object({
  reason: Reason,
  playbookIds: z.array(z.string()),
});
export type DeleteAdminAccountRequest = z.infer<typeof DeleteAdminAccountRequest>;

/** `userId` is a coach of the playbook, who becomes its owner. */
export const TransferAdminPlaybookRequest = z.object({ reason: Reason, userId: z.string() });
export type TransferAdminPlaybookRequest = z.infer<typeof TransferAdminPlaybookRequest>;

/** `handle` is the user ID of the account that becomes an editor, with or without its "@". */
export const AddAdminMemberRequest = z.object({
  reason: Reason,
  handle: z.string().trim().min(1).max(100),
});
export type AddAdminMemberRequest = z.infer<typeof AddAdminMemberRequest>;

// One line of the record. The account and the playbook are the ones the action was about: the
// coach who was added, removed, or made the owner, and the playbook that happened in. After a
// deletion the line keeps the id alone of an account, and the id and the code of a playbook, so
// the record holds no name or address of someone who is gone.
export type AdminAction = {
  readonly id: string;
  readonly at: number;
  readonly action: AdminActionName;
  /** `name` is null for an operator whose account is gone. */
  readonly operator: { readonly id: string; readonly name: string | null };
  /** `name` and `handle` are null for an account that is gone. */
  readonly account: {
    readonly id: string;
    readonly name: string | null;
    readonly handle: string | null;
  } | null;
  readonly playbook: { readonly id: string; readonly code: string | null } | null;
  readonly reason: string;
};

export type AdminActionsResponse = {
  /** One page of ADMIN_PAGE_SIZE, the latest first. */
  readonly actions: readonly AdminAction[];
  readonly total: number;
};
