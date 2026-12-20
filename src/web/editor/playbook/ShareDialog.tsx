import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import {
  type InviteLink,
  type Member,
  type Playbook,
  VIEW_PASSWORD_MAX_LENGTH,
  VIEW_PASSWORD_MIN_LENGTH,
  type ViewLink,
} from "../../../shared/api";
import {
  createInviteLink,
  createViewLink,
  getInviteLink,
  getMembers,
  getViewLink,
  regenerateViewLink,
  removeMember,
  revokeInviteLink,
  revokeViewLink,
  updateViewLink,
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
      readonly viewLink: ViewLink | null;
      readonly inviteLink: InviteLink | null;
      readonly members: readonly Member[];
    };

function inviteUrl(inviteLink: InviteLink): string {
  return new URL(`/join/${inviteLink.token}`, window.location.origin).toString();
}

function viewUrl(viewLink: ViewLink): string {
  return new URL(`/v/${viewLink.token}`, window.location.origin).toString();
}

function copyToClipboard(text: string, onCopied: () => void) {
  navigator.clipboard
    .writeText(text)
    .then(onCopied)
    .catch(() => window.alert("The link could not be copied. Select it and copy it by hand."));
}

// The owner's sharing dialog (PRD 3.3): the view link for players, the invite link for coaches, and
// the members. A native <dialog>, opened as a modal so that the page behind it is inert while it is up.
export function ShareDialog({ playbook, isOpen, onClose }: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, setState] = useState<SharingState>({ status: "loading" });
  const [copied, setCopied] = useState<"view" | "invite" | null>(null);
  const [isCreatingInviteLink, setIsCreatingInviteLink] = useState(false);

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
      getViewLink(playbook.id, controller.signal),
      getInviteLink(playbook.id, controller.signal),
      getMembers(playbook.id, controller.signal),
    ])
      .then(([{ viewLink }, { inviteLink }, { members }]) =>
        setState({ status: "ready", viewLink, inviteLink, members }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [isOpen, playbook.id]);

  const setViewLink = (viewLink: ViewLink | null) => {
    setState((current) => (current.status === "ready" ? { ...current, viewLink } : current));
  };

  const setInviteLink = (inviteLink: InviteLink | null) => {
    setState((current) => (current.status === "ready" ? { ...current, inviteLink } : current));
  };

  const addInviteLink = () => {
    setIsCreatingInviteLink(true);
    createInviteLink(playbook.id)
      .then(({ inviteLink }) => setInviteLink(inviteLink))
      .catch(() => window.alert("The invite link could not be created. Try again."))
      .finally(() => setIsCreatingInviteLink(false));
  };

  const dropInviteLink = () => {
    const confirmed = window.confirm(
      "Revoke the invite link? Coaches who already joined stay; the link stops working.",
    );
    if (!confirmed) return;
    revokeInviteLink(playbook.id)
      .then(() => {
        setInviteLink(null);
        setCopied((current) => (current === "invite" ? null : current));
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
          <ViewLinkSection
            playbookId={playbook.id}
            viewLink={state.viewLink}
            copyLabel={copied === "view" ? "Copied" : "Copy"}
            onCopy={(link) => copyToClipboard(viewUrl(link), () => setCopied("view"))}
            onChange={(viewLink) => {
              setViewLink(viewLink);
              setCopied((current) => (current === "view" ? null : current));
            }}
          />
          <section className="dialog-section">
            <h3>Invite link</h3>
            <p className="muted">
              Anyone who opens the link and signs in joins as an editor. Editors draw, rename,
              reorder, and delete plays, and publish.
            </p>
            {state.inviteLink === null ? (
              <button
                type="button"
                className="button button-small"
                disabled={isCreatingInviteLink}
                onClick={addInviteLink}
              >
                Create invite link
              </button>
            ) : (
              <div className="link-row">
                <input
                  className="link-url"
                  readOnly
                  value={inviteUrl(state.inviteLink)}
                  aria-label="Invite link"
                  onFocus={(event) => event.target.select()}
                />
                <button
                  type="button"
                  className="button button-small"
                  onClick={() =>
                    state.inviteLink !== null &&
                    copyToClipboard(inviteUrl(state.inviteLink), () => setCopied("invite"))
                  }
                >
                  {copied === "invite" ? "Copied" : "Copy"}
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
                    <span className="muted"> @{member.handle}</span>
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

type ViewLinkSectionProps = {
  readonly playbookId: string;
  readonly viewLink: ViewLink | null;
  readonly copyLabel: "Copy" | "Copied";
  readonly onCopy: (viewLink: ViewLink) => void;
  /** The link after a change the Worker confirmed; null once it is revoked. */
  readonly onChange: (viewLink: ViewLink | null) => void;
};

// The view link (PRD 3.5): the URL players open, the password on it, and the two ways to stop it.
// `isAddingPassword` holds the "Require a password" box checked while the password is still being
// typed; once the Worker has it, the link's own `hasPassword` keeps the box checked.
function ViewLinkSection({
  playbookId,
  viewLink,
  copyLabel,
  onCopy,
  onChange,
}: ViewLinkSectionProps) {
  const [isAddingPassword, setIsAddingPassword] = useState(false);
  const [password, setPassword] = useState("");
  // The request that is out, if any. Its control waits for the answer: a second click on "Create
  // view link" would ask for a second link, and the password box would read as an ignored click.
  const [pending, setPending] = useState<"create" | "password" | null>(null);
  const hasPassword = viewLink?.hasPassword ?? false;
  const isPasswordFormOpen = hasPassword || isAddingPassword;

  const create = () => {
    setPending("create");
    createViewLink(playbookId, {})
      .then(({ viewLink: created }) => onChange(created))
      .catch(() => window.alert("The view link could not be created. Try again."))
      .finally(() => setPending(null));
  };

  const togglePassword = (isChecked: boolean) => {
    if (isChecked) {
      setIsAddingPassword(true);
      return;
    }
    setIsAddingPassword(false);
    setPassword("");
    if (!hasPassword) return;
    setPending("password");
    updateViewLink(playbookId, { password: null })
      .then(({ viewLink: updated }) => onChange(updated))
      .catch(() => window.alert("The password could not be removed. Try again."))
      .finally(() => setPending(null));
  };

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending("password");
    updateViewLink(playbookId, { password })
      .then(({ viewLink: updated }) => {
        onChange(updated);
        setIsAddingPassword(false);
        setPassword("");
      })
      .catch(() => window.alert("The password could not be set. Try again."))
      .finally(() => setPending(null));
  };

  const regenerate = () => {
    const confirmed = window.confirm(
      "Regenerate the view link? The link you sent out stops working; the password stays.",
    );
    if (!confirmed) return;
    regenerateViewLink(playbookId)
      .then(({ viewLink: regenerated }) => onChange(regenerated))
      .catch(() => window.alert("The view link could not be regenerated. Try again."));
  };

  const revoke = () => {
    if (!window.confirm("Revoke the view link? Players can no longer open the playbook.")) return;
    revokeViewLink(playbookId)
      .then(() => {
        onChange(null);
        setIsAddingPassword(false);
        setPassword("");
      })
      .catch(() => window.alert("The view link could not be revoked. Try again."));
  };

  return (
    <section className="dialog-section">
      <h3>View link</h3>
      <p className="muted">
        Players open the view link on a phone and see the published snapshot. No account is needed.
      </p>
      {viewLink === null ? (
        <button
          type="button"
          className="button button-small"
          disabled={pending === "create"}
          onClick={create}
        >
          Create view link
        </button>
      ) : (
        <>
          <div className="link-row">
            <input
              className="link-url"
              readOnly
              value={viewUrl(viewLink)}
              aria-label="View link"
              onFocus={(event) => event.target.select()}
            />
            <button type="button" className="button button-small" onClick={() => onCopy(viewLink)}>
              {copyLabel}
            </button>
          </div>
          <form className="view-link-password" onSubmit={submitPassword}>
            <label>
              <input
                type="checkbox"
                checked={isPasswordFormOpen}
                disabled={pending === "password"}
                onChange={(event) => togglePassword(event.target.checked)}
              />
              Require a password
            </label>
            {isPasswordFormOpen && (
              <>
                {hasPassword && <span className="muted">A password is set.</span>}
                <input
                  type="password"
                  value={password}
                  minLength={VIEW_PASSWORD_MIN_LENGTH}
                  maxLength={VIEW_PASSWORD_MAX_LENGTH}
                  placeholder={hasPassword ? "New password" : "Password"}
                  aria-label={hasPassword ? "New password" : "Password"}
                  autoComplete="new-password"
                  required
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="submit"
                  className="button button-small"
                  disabled={pending === "password"}
                >
                  {hasPassword ? "Change password" : "Set password"}
                </button>
              </>
            )}
          </form>
          <div className="view-link-actions">
            <button type="button" className="button button-small button-quiet" onClick={regenerate}>
              Regenerate link
            </button>
            <button type="button" className="button button-small button-quiet" onClick={revoke}>
              Revoke link
            </button>
          </div>
        </>
      )}
    </section>
  );
}
