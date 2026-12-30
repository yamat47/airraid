import type { ReactNode } from "react";
import type { Member } from "../../../shared/api";

type MemberListProps = {
  readonly members: readonly Member[];
  /** What the reader can do to that member, after the role. */
  readonly renderActions: (member: Member) => ReactNode;
};

// The coaches of a playbook as each other see them: the name, the user ID, and the role.
export function MemberList({ members, renderActions }: MemberListProps) {
  return (
    <ul className="member-list">
      {members.map((member) => (
        <li key={member.userId} className="member-item">
          <span className="member-name">
            {member.name}
            {member.handle !== null && <span className="muted"> @{member.handle}</span>}
          </span>
          <span className="member-role">{member.role}</span>
          {renderActions(member)}
        </li>
      ))}
    </ul>
  );
}
