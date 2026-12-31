import type { PlaybookEvent } from "../../../shared/api";
import type { Role } from "../../../shared/roles";
import { describePlayCount } from "../../published/format";

// An account that was deleted leaves its events without a name.
const SOMEONE = "A coach who left AirRaid";

// The play or the template an event is about, by the title it had then.
function named(kind: "play" | "template", title: string | undefined): string {
  return title === undefined ? `a ${kind}` : `the ${kind} "${title}"`;
}

function withArticle(role: Role | undefined): string {
  return role === "viewer" ? "a viewer" : "an editor";
}

function plural(role: Role | undefined): string {
  return role === "viewer" ? "viewers" : "editors";
}

/** What an event of the record says happened, to follow the name of who did it. */
function describeAction(event: PlaybookEvent): string {
  const member = event.member?.name ?? "a coach who left AirRaid";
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
      return `hid ${named("play", event.title)} from players`;
    case "play.shown":
      return `showed ${named("play", event.title)} to players again`;
    case "template.created":
      return `added ${named("template", event.title)}`;
    case "template.deleted":
      return `deleted ${named("template", event.title)}`;
    case "member.joined":
      return `joined as ${withArticle(event.role)}`;
    case "member.left":
      return "left the playbook";
    case "member.removed":
      return `removed ${member}`;
    case "member.role_changed":
      return `made ${member} ${withArticle(event.role)}`;
    case "invite_link.created":
      return `turned on the invite link for ${plural(event.role)}`;
    case "invite_link.role_changed":
      return `set the invite link to add new coaches as ${plural(event.role)}`;
    case "invite_link.revoked":
      return "turned off the invite link";
    case "view_link.created":
      return "turned on the player link";
    case "view_link.password_changed":
      return "changed the player link's password";
    case "view_link.regenerated":
      return "replaced the player link";
    case "view_link.revoked":
      return "turned off the player link";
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
