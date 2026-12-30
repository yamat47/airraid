import { type FormEvent, useEffect, useId, useState } from "react";
import {
  type InviteLink,
  type Member,
  type PublishedSnapshot,
  VIEW_PASSWORD_MAX_LENGTH,
  VIEW_PASSWORD_MIN_LENGTH,
  type ViewLink,
} from "../../../shared/api";
import { describePlayCount, formatPublishedAt } from "../../published/format";
import {
  createInviteLink,
  createViewLink,
  getInviteLink,
  getMembers,
  regenerateViewLink,
  removeMember,
  revokeInviteLink,
  revokeViewLink,
  setInviteLinkRole,
  setMemberRole,
  transferPlaybook,
  updateViewLink,
} from "../api";
import { Dialog } from "../ui/Dialog";
import { MemberList } from "./MemberList";

type ShareDialogProps = {
  readonly playbookId: string;
  readonly title: string;
  /** What is published, which is what a player with the link sees. */
  readonly snapshot: PublishedSnapshot | null;
  /** The players' link, which the page holds: its banner offers the same link. */
  readonly viewLink: ViewLink | null;
  readonly onViewLinkChange: (viewLink: ViewLink | null) => void;
  /** The playbook has another owner now, so this dialog is no longer the user's. */
  readonly onTransferred: () => void;
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

type CoachesState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | {
      readonly status: "ready";
      readonly inviteLink: InviteLink | null;
      readonly members: readonly Member[];
    };

const expiryFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export function viewUrl(viewLink: ViewLink): string {
  return new URL(`/v/${viewLink.token}`, window.location.origin).toString();
}

function inviteUrl(inviteLink: InviteLink): string {
  return new URL(`/join/${inviteLink.token}`, window.location.origin).toString();
}

export function copyToClipboard(text: string, onCopied: () => void) {
  navigator.clipboard
    .writeText(text)
    .then(onCopied)
    .catch(() => window.alert("The link could not be copied. Select it and copy it by hand."));
}

// The owner's sharing dialog (PRD 3.4 and 3.6): who the playbook is shared with, in two groups. The
// players read the published version through a link; the coaches join through another and edit
// the playbook, or read what is published of it, as the owner decides. Each link is there while its switch is on.
export function ShareDialog({
  playbookId,
  title,
  snapshot,
  viewLink,
  onViewLinkChange,
  onTransferred,
  isOpen,
  onClose,
}: ShareDialogProps) {
  return (
    <Dialog title={`Share "${title}"`} isOpen={isOpen} onClose={onClose}>
      <p className="dialog-status muted">
        {snapshot === null
          ? "Nothing is published yet. Players see the playbook once it is published."
          : `Published ${formatPublishedAt(snapshot.publishedAt)}, ${describePlayCount(snapshot.items.length)}. Players see this version.`}
      </p>
      <PlayersSection playbookId={playbookId} viewLink={viewLink} onChange={onViewLinkChange} />
      {/* Mounted while open only, so every opening reads the members and the invite link again. */}
      {isOpen && (
        <CoachesSection playbookId={playbookId} title={title} onTransferred={onTransferred} />
      )}
    </Dialog>
  );
}

type SwitchProps = {
  readonly label: string;
  readonly isOn: boolean;
  readonly isDisabled: boolean;
  readonly onChange: (isOn: boolean) => void;
};

function Switch({ label, isOn, isDisabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-label={label}
      aria-checked={isOn}
      disabled={isDisabled}
      onClick={() => onChange(!isOn)}
    />
  );
}

type PlayersSectionProps = {
  readonly playbookId: string;
  readonly viewLink: ViewLink | null;
  /** The link after a change the Worker confirmed; null once it is switched off. */
  readonly onChange: (viewLink: ViewLink | null) => void;
};

// The players' side (PRD 3.6): the link they open, the password on it, and replacing it. The
// link exists while the switch is on; switching it off revokes it.
function PlayersSection({ playbookId, viewLink, onChange }: PlayersSectionProps) {
  const passwordId = useId();
  const [password, setPassword] = useState("");
  const [isCopied, setIsCopied] = useState(false);
  // The request that is out, if any. Its control waits for the answer: a second click on the
  // switch would ask for a second link.
  const [pending, setPending] = useState<"switch" | "password" | null>(null);
  const hasPassword = viewLink?.hasPassword ?? false;

  const change = (next: ViewLink | null) => {
    setIsCopied(false);
    onChange(next);
  };

  const switchTo = (isOn: boolean) => {
    if (isOn) {
      setPending("switch");
      createViewLink(playbookId, {})
        .then(({ viewLink: created }) => change(created))
        .catch(() => window.alert("The link could not be switched on. Try again."))
        .finally(() => setPending(null));
      return;
    }
    const confirmed = window.confirm(
      "Switch the players' link off? The link you sent out stops working, and switching it on again makes a new one.",
    );
    if (!confirmed) return;
    setPending("switch");
    revokeViewLink(playbookId)
      .then(() => {
        change(null);
        setPassword("");
      })
      .catch(() => window.alert("The link could not be switched off. Try again."))
      .finally(() => setPending(null));
  };

  const savePassword = (next: string | null) => {
    setPending("password");
    updateViewLink(playbookId, { password: next })
      .then(({ viewLink: updated }) => {
        change(updated);
        setPassword("");
      })
      .catch(() =>
        window.alert(
          next === null
            ? "The password could not be removed. Try again."
            : "The password could not be set. Try again.",
        ),
      )
      .finally(() => setPending(null));
  };

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    savePassword(password);
  };

  const regenerate = () => {
    const confirmed = window.confirm(
      "Replace the players' link? The link you sent out stops working; the password stays.",
    );
    if (!confirmed) return;
    regenerateViewLink(playbookId)
      .then(({ viewLink: regenerated }) => change(regenerated))
      .catch(() => window.alert("The link could not be replaced. Try again."));
  };

  return (
    <section className="dialog-section">
      <div className="dialog-section-header">
        <h3>Players</h3>
        <span className="muted">Can view</span>
        <Switch
          label="Players can view"
          isOn={viewLink !== null}
          isDisabled={pending === "switch"}
          onChange={switchTo}
        />
      </div>
      <p className="muted">
        Anyone with the link reads the published version, on a phone or on paper. No account is
        needed.
      </p>
      {viewLink !== null && (
        <>
          <div className="link-row">
            <input
              className="link-url"
              readOnly
              value={viewUrl(viewLink)}
              aria-label="Players' link"
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="button button-small"
              onClick={() => copyToClipboard(viewUrl(viewLink), () => setIsCopied(true))}
            >
              {isCopied ? "Copied" : "Copy"}
            </button>
          </div>
          <form className="link-option" onSubmit={submitPassword}>
            <label htmlFor={passwordId}>Password</label>
            <input
              id={passwordId}
              type="password"
              value={password}
              minLength={VIEW_PASSWORD_MIN_LENGTH}
              maxLength={VIEW_PASSWORD_MAX_LENGTH}
              placeholder={hasPassword ? "New password" : "None"}
              autoComplete="new-password"
              required
              onChange={(event) => setPassword(event.target.value)}
            />
            <button type="submit" className="button button-small" disabled={pending === "password"}>
              {hasPassword ? "Change" : "Set"}
            </button>
            {hasPassword && (
              <>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  disabled={pending === "password"}
                  onClick={() => savePassword(null)}
                >
                  Remove
                </button>
                <span className="link-option-note muted">A password is set.</span>
              </>
            )}
          </form>
          <div className="link-option">
            <span className="muted">A link that got out can be replaced.</span>
            <button type="button" className="button button-small button-quiet" onClick={regenerate}>
              Replace
            </button>
          </div>
        </>
      )}
    </section>
  );
}

type CoachesSectionProps = {
  readonly playbookId: string;
  readonly title: string;
  readonly onTransferred: () => void;
};

// The coaches' side (PRD 3.4): the invite link, there while its switch is on, and who has joined.
function CoachesSection({ playbookId, title, onTransferred }: CoachesSectionProps) {
  const [state, setState] = useState<CoachesState>({ status: "loading" });
  const [isCopied, setIsCopied] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getInviteLink(playbookId, controller.signal),
      getMembers(playbookId, controller.signal),
    ])
      .then(([{ inviteLink }, { members }]) => setState({ status: "ready", inviteLink, members }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [playbookId]);

  const setInviteLink = (inviteLink: InviteLink | null) => {
    setIsCopied(false);
    setState((current) => (current.status === "ready" ? { ...current, inviteLink } : current));
  };

  const switchTo = (isOn: boolean) => {
    if (isOn) {
      setIsSwitching(true);
      createInviteLink(playbookId)
        .then(({ inviteLink }) => setInviteLink(inviteLink))
        .catch(() => window.alert("The invite link could not be switched on. Try again."))
        .finally(() => setIsSwitching(false));
      return;
    }
    const confirmed = window.confirm(
      "Switch the invite link off? Coaches who already joined stay; the link stops working.",
    );
    if (!confirmed) return;
    setIsSwitching(true);
    revokeInviteLink(playbookId)
      .then(() => setInviteLink(null))
      .catch(() => window.alert("The invite link could not be switched off. Try again."))
      .finally(() => setIsSwitching(false));
  };

  // The coaches who joined keep their role; the link decides for the ones who join from now on.
  const setJoinRole = (role: InviteLink["role"]) => {
    setIsSwitching(true);
    setInviteLinkRole(playbookId, { role })
      .then(({ inviteLink }) => setInviteLink(inviteLink))
      .catch(() => window.alert("The invite link could not be changed. Try again."))
      .finally(() => setIsSwitching(false));
  };

  const dropMember = (member: Member) => {
    const isInviting = state.status === "ready" && state.inviteLink !== null;
    const confirmed = window.confirm(
      `Remove ${member.name} from "${title}"?${isInviting ? " The invite link is switched off too, so that they cannot join again with it." : ""}`,
    );
    if (!confirmed) return;
    removeMember(playbookId, member.userId)
      .then(() => {
        setState((current) =>
          current.status === "ready"
            ? {
                ...current,
                inviteLink: null,
                members: current.members.filter((m) => m.userId !== member.userId),
              }
            : current,
        );
      })
      .catch(() => window.alert(`${member.name} could not be removed. Try again.`));
  };

  // An editor becomes a viewer and a viewer an editor. Taking the editing away asks first: it is
  // the one of the two the coach will notice in the middle of their work.
  const changeRole = (member: Member) => {
    const role = member.role === "editor" ? "viewer" : "editor";
    if (
      role === "viewer" &&
      !window.confirm(
        `Make ${member.name} a viewer of "${title}"? They read what is published and can no longer see or change the plays in Edit, or publish.`,
      )
    ) {
      return;
    }
    setMemberRole(playbookId, member.userId, { role })
      .then(({ member: changed }) => {
        setState((current) =>
          current.status === "ready"
            ? {
                ...current,
                members: current.members.map((other) =>
                  other.userId === changed.userId ? { ...other, role: changed.role } : other,
                ),
              }
            : current,
        );
      })
      .catch(() => window.alert(`The role of ${member.name} could not be changed. Try again.`));
  };

  const handOverTo = (member: Member) => {
    const confirmed = window.confirm(
      `Make ${member.name} the owner of "${title}"? You stay in it as an editor. From then on only ${member.name} can share, rename, or delete it.`,
    );
    if (!confirmed) return;
    transferPlaybook(playbookId, { userId: member.userId })
      .then(onTransferred)
      .catch(() => window.alert(`${member.name} could not be made the owner. Try again.`));
  };

  const inviteLink = state.status === "ready" ? state.inviteLink : null;

  return (
    <section className="dialog-section">
      <div className="dialog-section-header">
        <h3>Coaches</h3>
        <span className="muted">Can edit or view</span>
        <Switch
          label="Coaches can join"
          isOn={inviteLink !== null}
          isDisabled={state.status !== "ready" || isSwitching}
          onChange={switchTo}
        />
      </div>
      <p className="muted">
        Anyone who opens the invite link and signs in can join. Editors draw, tag, reorder, and
        delete plays, and publish. Viewers read what is published, as the players do, and are listed
        here by name.
      </p>
      {state.status === "loading" && <p className="muted">Loading.</p>}
      {state.status === "error" && (
        <p className="notice notice-error">The coaches could not be loaded.</p>
      )}
      {inviteLink !== null && (
        <div className="link-row">
          <input
            className="link-url"
            readOnly
            value={inviteUrl(inviteLink)}
            aria-label="Invite link"
            onFocus={(event) => event.target.select()}
          />
          <button
            type="button"
            className="button button-small"
            onClick={() => copyToClipboard(inviteUrl(inviteLink), () => setIsCopied(true))}
          >
            {isCopied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {inviteLink !== null && (
        <div className="link-option">
          <span className="muted">
            Whoever joins with it becomes {inviteLink.role === "editor" ? "an editor" : "a viewer"}.
            It works until {expiryFormat.format(inviteLink.expiresAt)}.
          </span>
          <button
            type="button"
            className="button button-small button-quiet"
            disabled={isSwitching}
            onClick={() => setJoinRole(inviteLink.role === "editor" ? "viewer" : "editor")}
          >
            {inviteLink.role === "editor" ? "Join as viewers" : "Join as editors"}
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <MemberList
          members={state.members}
          renderActions={(member) =>
            member.role !== "owner" && (
              <>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  aria-label={`Make ${member.name} ${member.role === "editor" ? "a viewer" : "an editor"}`}
                  onClick={() => changeRole(member)}
                >
                  {member.role === "editor" ? "Make viewer" : "Make editor"}
                </button>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  onClick={() => handOverTo(member)}
                >
                  Make owner
                </button>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  onClick={() => dropMember(member)}
                >
                  Remove
                </button>
              </>
            )
          }
        />
      )}
    </section>
  );
}
