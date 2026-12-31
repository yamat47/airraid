import type { ReactNode } from "react";
import type { Member } from "../../../shared/api";
import { ROLE_NAMES } from "./roleNames";

type MemberListProps = {
  readonly members: readonly Member[];
  /** What the reader can do to that member. */
  readonly renderActions: (member: Member) => ReactNode;
};

// The members of a playbook as each other see them: the name and the user ID. Everyone in the
// list edits, so only the owner is marked.
export function MemberList({ members, renderActions }: MemberListProps) {
  return (
    <ul className="member-list">
      {members.map((member) => (
        <li key={member.userId} className="member-item">
          <span className="member-name">
            {member.name}
            {member.handle !== null && <span className="muted"> @{member.handle}</span>}
          </span>
          <span className="member-controls">
            {member.role === "owner" && <span className="member-role">{ROLE_NAMES.owner}</span>}
            {renderActions(member)}
          </span>
        </li>
      ))}
    </ul>
  );
}
