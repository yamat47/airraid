// What the record of a playbook holds ("The record of a playbook" in docs/design.md): the things
// done to the playbook and to who can reach it. A save of a diagram is not among them. It happens
// as a user draws, and the play itself says who saved it last.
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
  "play_link.created",
  "play_link.revoked",
] as const;
export type EventAction = (typeof EVENT_ACTIONS)[number];

// A member could once be a viewer, who signed in and read what was published and nothing else.
// The record keeps an event for a year, so the events of that time are still read
// ("member.role_changed", "invite_link.role_changed", and the role in the others), and none is
// written any more.
export type PastRole = "editor" | "viewer";

// What an event is about, as the row holds it. A user is held by id and never by name, so that
// deleting an account takes the name out of every record.
export type StoredEventSubject = {
  /** The title the play, the template, or the playbook had at that moment. */
  readonly title?: string;
  /** The user the event is about, where that is not the one who did it. */
  readonly userId?: string;
  /**
   * The role a member or an invite link was given, in an event from the time a member could be a
   * viewer. Nothing writes it now: whoever joins is an editor.
   */
  readonly role?: PastRole;
  /** How many plays were published. */
  readonly playCount?: number;
};

// How long an event is kept.
export const EVENT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

// How many events one request answers.
export const EVENTS_PAGE_SIZE = 50;
