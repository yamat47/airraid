import type { PlaybookEvent } from "../../../shared/api";
import type { PastRole } from "../../../shared/events";
import { describePlayCount } from "../../published/format";

// An account that was deleted leaves its events without a name.
const SOMEONE = "Someone who left AirRaid";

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
function describeAction(event: PlaybookEvent): string {
  const member = event.member?.name ?? "someone who left AirRaid";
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

/** One line of the record: who did what. */
export function describeEvent(event: PlaybookEvent): string {
  return `${event.actor?.name ?? SOMEONE} ${describeAction(event)}`;
}
