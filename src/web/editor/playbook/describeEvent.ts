import type { Person, PlaybookEvent } from "../../../shared/api";
import type { PastRole } from "../../../shared/events";
import { describePlayCount } from "../../published/format";

// The reader's own name on every line of their own playbook says nothing, so the reader is "you".
// A user ID is one user's for good, and an event carries no other id of who it names. An account
// that was deleted leaves its events without a name.
function nameOf(person: Person | null, readerHandle: string): string {
  if (person === null) return "someone who left AirRaid";
  return person.handle === readerHandle ? "you" : person.name;
}

// The words above open a line with a capital. A name stays as its user wrote it.
function openingWith(person: Person | null, readerHandle: string): string {
  const name = nameOf(person, readerHandle);
  if (person !== null && person.handle !== readerHandle) return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// The play or the template an event is about, by the title it had then.
function named(kind: "play" | "template", title: string | undefined): string {
  return title === undefined ? `a ${kind}` : `the ${kind} "${title}"`;
}

// An event carries a role only from the time a member could be a viewer (PastRole), and the
// record says so where that is what happened.
function withArticle(role: PastRole | undefined): string {
  return role === "viewer" ? "a viewer" : "an editor";
}

function plural(role: PastRole | undefined): string {
  return role === "viewer" ? "viewers" : "editors";
}

/** What an event of the record says happened, to follow the name of who did it. */
function describeAction(event: PlaybookEvent, readerHandle: string): string {
  const member = nameOf(event.member ?? null, readerHandle);
  switch (event.action) {
    case "playbook.created":
      return event.title === undefined
        ? "created the playbook"
        : `created the playbook as "${event.title}"`;
    case "playbook.renamed":
      return event.title === undefined
        ? "renamed the playbook"
        : `renamed the playbook to "${event.title}"`;
    case "playbook.deleted":
      return "deleted the playbook";
    case "playbook.restored":
      return "restored the playbook";
    case "playbook.duplicated":
      return "duplicated the playbook";
    case "playbook.transferred":
      return `made ${member} the owner`;
    case "playbook.published":
      return event.playCount === undefined
        ? "published"
        : `published ${describePlayCount(event.playCount)}`;
    case "play.created":
      return `added ${named("play", event.title)}`;
    case "play.deleted":
      return `deleted ${named("play", event.title)}`;
    case "play.restored":
      return `restored ${named("play", event.title)}`;
    case "play.removed":
      return `permanently deleted ${named("play", event.title)}`;
    case "play.hidden":
      return `hid ${named("play", event.title)} from viewers`;
    case "play.shown":
      return `showed ${named("play", event.title)} to viewers again`;
    case "template.created":
      return `added ${named("template", event.title)}`;
    case "template.deleted":
      return `deleted ${named("template", event.title)}`;
    case "member.joined":
      return event.role === "viewer" ? "joined as a viewer" : "joined the playbook";
    case "member.left":
      return "left the playbook";
    case "member.removed":
      return `removed ${member}`;
    case "member.role_changed":
      return `made ${member} ${withArticle(event.role)}`;
    case "invite_link.created":
      return event.role === "viewer"
        ? "turned on the invite link for viewers"
        : "turned on the invite link";
    case "invite_link.role_changed":
      return `set the invite link to add new people as ${plural(event.role)}`;
    case "invite_link.revoked":
      return "turned off the invite link";
    case "view_link.created":
      return "turned on the view link";
    case "view_link.password_changed":
      return "changed the view link's password";
    case "view_link.regenerated":
      return "replaced the view link";
    case "view_link.revoked":
      return "turned off the view link";
    case "play_link.created":
      return `turned on the play link of ${named("play", event.title)}`;
    case "play_link.revoked":
      return `turned off the play link of ${named("play", event.title)}`;
    default: {
      const exhaustive: never = event.action;
      return exhaustive;
    }
  }
}

/** One line of the record: who did what, as the user with the ID `readerHandle` reads it. */
export function describeEvent(event: PlaybookEvent, readerHandle: string): string {
  return `${openingWith(event.actor, readerHandle)} ${describeAction(event, readerHandle)}`;
}
