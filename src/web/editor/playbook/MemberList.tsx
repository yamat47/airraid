import type { ReactNode } from "react";
import type { Member } from "../../../shared/api";
import { ROLE_NAMES } from "./roleNames";

type MemberListProps = {
  readonly members: readonly Member[];
  /**
   * The role of that member where the reader can change it: the control that does. Where it
   * renders nothing the role is its name.
   */
  readonly renderRole?: (member: Member) => ReactNode;
  /** What the reader can do to that member, after the role. */
  readonly renderActions: (member: Member) => ReactNode;
};

// The coaches of a playbook as each other see them: the name, the user ID, and the role.
export function MemberList({ members, renderRole, renderActions }: MemberListProps) {
  return (
    <ul className="member-list">
      {members.map((member) => (
        <li key={member.userId} className="member-item">
          <span className="member-name">
            {member.name}
            {member.handle !== null && <span className="muted"> @{member.handle}</span>}
          </span>
          <span className="member-controls">
            {renderRole?.(member) || <span className="member-role">{ROLE_NAMES[member.role]}</span>}
            {renderActions(member)}
          </span>
        </li>
      ))}
    </ul>
  );
}
