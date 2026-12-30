import type { Role } from "./roles";

// What the record of a playbook holds ("The record of a playbook" in docs/design.md): the things
// done to the playbook and to who can reach it. A save of a diagram is not among them. It happens
// as a coach draws, and the play itself says who saved it last.
export const EVENT_ACTIONS = [
  "playbook.created",
  "playbook.renamed",
  "playbook.deleted",
  "playbook.restored",
  "playbook.duplicated",
  "playbook.transferred",
  "playbook.published",
  "play.created",
  "play.deleted",
  "play.restored",
  "play.removed",
  "play.hidden",
  "play.shown",
  "template.created",
  "template.deleted",
  "member.joined",
  "member.left",
  "member.removed",
  "member.role_changed",
  "invite_link.created",
  "invite_link.role_changed",
  "invite_link.revoked",
  "view_link.created",
  "view_link.password_changed",
  "view_link.regenerated",
  "view_link.revoked",
] as const;
export type EventAction = (typeof EVENT_ACTIONS)[number];

// What an event is about, as the row holds it. A coach is held by id and never by name, so that
// deleting an account takes the name out of every record.
export type StoredEventSubject = {
  /** The title the play, the template, or the playbook had at that moment. */
  readonly title?: string;
  /** The coach the event is about, where that is not the one who did it. */
  readonly userId?: string;
  /** The role a coach or an invite link was given. */
  readonly role?: Role;
  /** How many plays were published. */
  readonly playCount?: number;
};

// How long an event is kept.
export const EVENT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

// How many events one request answers.
export const EVENTS_PAGE_SIZE = 50;
