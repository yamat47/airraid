import { useEffect, useId, useRef, useState } from "react";
import type { InviteLink, Member, Playbook } from "../../../shared/api";
import {
  createInviteLink,
  getInviteLink,
  getMembers,
  removeMember,
  revokeInviteLink,
} from "../api";

type ShareDialogProps = {
  readonly playbook: Playbook;
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

type SharingState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | {
      readonly status: "ready";
      readonly inviteLink: InviteLink | null;
      readonly members: readonly Member[];
    };

function inviteUrl(inviteLink: InviteLink): string {
  return new URL(`/join/${inviteLink.token}`, window.location.origin).toString();
}

// The owner's sharing dialog (PRD 3.3): the invite link and the members. A native <dialog>, opened
// as a modal so that the page behind it is inert while it is up.
export function ShareDialog({ playbook, isOpen, onClose }: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, setState] = useState<SharingState>({ status: "loading" });
  const [copyLabel, setCopyLabel] = useState<"Copy" | "Copied">("Copy");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || !isOpen) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    setState({ status: "loading" });
    Promise.all([
      getInviteLink(playbook.id, controller.signal),
      getMembers(playbook.id, controller.signal),
    ])
      .then(([{ inviteLink }, { members }]) => setState({ status: "ready", inviteLink, members }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [isOpen, playbook.id]);

  const setInviteLink = (inviteLink: InviteLink | null) => {
    setState((current) => (current.status === "ready" ? { ...current, inviteLink } : current));
  };

  const addInviteLink = () => {
    createInviteLink(playbook.id)
      .then(({ inviteLink }) => setInviteLink(inviteLink))
      .catch(() => window.alert("The invite link could not be created. Try again."));
  };

  const copyInviteLink = (inviteLink: InviteLink) => {
    navigator.clipboard
      .writeText(inviteUrl(inviteLink))
      .then(() => setCopyLabel("Copied"))
      .catch(() => window.alert("The link could not be copied. Select it and copy it by hand."));
  };

  const dropInviteLink = () => {
    const confirmed = window.confirm(
      "Revoke the invite link? Coaches who already joined stay; the link stops working.",
    );
    if (!confirmed) return;
    revokeInviteLink(playbook.id)
      .then(() => {
        setInviteLink(null);
        setCopyLabel("Copy");
      })
      .catch(() => window.alert("The invite link could not be revoked. Try again."));
  };

  const dropMember = (member: Member) => {
    if (!window.confirm(`Remove ${member.name} from "${playbook.title}"?`)) return;
    removeMember(playbook.id, member.userId)
      .then(() => {
        setState((current) =>
          current.status === "ready"
            ? { ...current, members: current.members.filter((m) => m.userId !== member.userId) }
            : current,
        );
      })
      .catch(() => window.alert(`${member.name} could not be removed. Try again.`));
  };

  return (
    <dialog ref={dialogRef} className="dialog" onClose={onClose} aria-labelledby={titleId}>
      <div className="dialog-header">
        <h2 id={titleId}>Share "{playbook.title}"</h2>
        <button type="button" className="button button-small button-quiet" onClick={onClose}>
          Close
        </button>
      </div>
      {state.status === "loading" && <p className="muted">Loading.</p>}
      {state.status === "error" && (
        <p className="notice notice-error">The sharing settings could not be loaded.</p>
      )}
      {state.status === "ready" && (
        <>
          <section className="dialog-section">
            <h3>Invite link</h3>
            <p className="muted">
              Anyone who opens the link and signs in joins as an editor. Editors draw, rename,
              reorder, and delete plays, and publish.
            </p>
            {state.inviteLink === null ? (
              <button type="button" className="button button-small" onClick={addInviteLink}>
                Create invite link
              </button>
            ) : (
              <div className="invite-row">
                <input
                  className="invite-url"
                  readOnly
                  value={inviteUrl(state.inviteLink)}
                  aria-label="Invite link"
                  onFocus={(event) => event.target.select()}
                />
                <button
                  type="button"
                  className="button button-small"
                  onClick={() => state.inviteLink !== null && copyInviteLink(state.inviteLink)}
                >
                  {copyLabel}
                </button>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  onClick={dropInviteLink}
                >
                  Revoke
                </button>
              </div>
            )}
          </section>
          <section className="dialog-section">
            <h3>Members</h3>
            <ul className="member-list">
              {state.members.map((member) => (
                <li key={member.userId} className="member-item">
                  <span className="member-name">
                    {member.name}
                    <span className="muted"> {member.email}</span>
                  </span>
                  <span className="member-role">{member.role}</span>
                  {member.role === "editor" && (
                    <button
                      type="button"
                      className="button button-small button-quiet"
                      onClick={() => dropMember(member)}
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </dialog>
  );
}
