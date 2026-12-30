import { type FormEvent, useEffect, useId, useState } from "react";
import {
  type InviteLink,
  type Member,
  type PublishedSnapshot,
  VIEW_PASSWORD_MAX_LENGTH,
  VIEW_PASSWORD_MIN_LENGTH,
  type ViewLink,
} from "../../../shared/api";
import { ASSIGNABLE_ROLES, type AssignableRole } from "../../../shared/roles";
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
import { useConfirm } from "../ui/Confirm";
import { Dialog } from "../ui/Dialog";
import { FailureNotice } from "../ui/FailureNotice";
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
  /**
   * The dialog was opened because the browser refused to copy the players' link somewhere else:
   * it opens saying so, over the field to copy from by hand.
   */
  readonly wasCopyRefused?: boolean;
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

/** The browser can refuse the clipboard; `onRefused` is then left to offer another way. */
export function copyToClipboard(text: string, onCopied: () => void, onRefused: () => void) {
  navigator.clipboard.writeText(text).then(onCopied).catch(onRefused);
}

const COPY_REFUSED = "The link could not be copied. Select it and copy it by hand.";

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
  wasCopyRefused = false,
  onClose,
}: ShareDialogProps) {
  return (
    <Dialog title={`Share "${title}"`} isOpen={isOpen} onClose={onClose}>
      <p className="dialog-status muted">
        {snapshot === null
          ? "Nothing is published yet. Players see the playbook once it is published."
          : `Published ${formatPublishedAt(snapshot.publishedAt)}, ${describePlayCount(snapshot.items.length)}. Players see this version.`}
      </p>
      {/* Both are mounted while open only. Every opening then reads the members and the invite
          link again, and finds no password typed, "Copied", or failure left from the last one. */}
      {isOpen && (
        <>
          <PlayersSection
            playbookId={playbookId}
            viewLink={viewLink}
            initialFailure={wasCopyRefused ? COPY_REFUSED : null}
            onChange={onViewLinkChange}
          />
          <CoachesSection playbookId={playbookId} title={title} onTransferred={onTransferred} />
        </>
      )}
    </Dialog>
  );
}

type SwitchProps = {
  readonly label: string;
  /** What the switch is on or off for, as the words beside it name it: "Link", "Invite link". */
  readonly subject: string;
  /** Null until it is known, which a switch that is read with its coaches is not at first. */
  readonly isOn: boolean | null;
  readonly isDisabled: boolean;
  readonly onChange: (isOn: boolean) => void;
};

// The state is in words beside the switch, because which end of it is "on" is not something its
// two colors say. The words are for the eye: the switch itself tells a screen reader its state.
// While the state is not known there are no words, so that the dialog never says "off" of a link
// that is on.
function Switch({ label, subject, isOn, isDisabled, onChange }: SwitchProps) {
  return (
    <>
      {isOn !== null && (
        <span className="switch-state" aria-hidden="true">
          {subject} {isOn ? "on" : "off"}
        </span>
      )}
      <button
        type="button"
        role="switch"
        className="switch"
        aria-label={label}
        aria-checked={isOn === true}
        disabled={isDisabled || isOn === null}
        onClick={() => onChange(isOn !== true)}
      />
    </>
  );
}

const ROLE_NAMES: Readonly<Record<AssignableRole, string>> = { editor: "Editor", viewer: "Viewer" };

type RoleSelectProps = {
  /** The name of the select where no label on the screen names it. */
  readonly label?: string;
  /** For the label on the screen to point at. */
  readonly id?: string;
  readonly role: AssignableRole;
  readonly isDisabled?: boolean;
  readonly onChange: (role: AssignableRole) => void;
};

// The role of one coach, or the one the invite link gives. It shows the role it was handed, so a
// change the owner takes back at the confirm, or one the Worker refuses, leaves it where it was.
function RoleSelect({ label, id, role, isDisabled = false, onChange }: RoleSelectProps) {
  return (
    <select
      className="select"
      id={id}
      aria-label={label}
      value={role}
      disabled={isDisabled}
      onChange={(event) => {
        const chosen = ASSIGNABLE_ROLES.find((candidate) => candidate === event.target.value);
        if (chosen !== undefined) onChange(chosen);
      }}
    >
      {ASSIGNABLE_ROLES.map((candidate) => (
        <option key={candidate} value={candidate}>
          {ROLE_NAMES[candidate]}
        </option>
      ))}
    </select>
  );
}

type PlayersSectionProps = {
  readonly playbookId: string;
  readonly viewLink: ViewLink | null;
  /** What the group says could not be done as it opens, if anything. */
  readonly initialFailure: string | null;
  /** The link after a change the Worker confirmed; null once it is switched off. */
  readonly onChange: (viewLink: ViewLink | null) => void;
};

// The players' side (PRD 3.6): the link they open, the password on it, and replacing it. The
// link exists while the switch is on; switching it off revokes it.
function PlayersSection({ playbookId, viewLink, initialFailure, onChange }: PlayersSectionProps) {
  const passwordId = useId();
  const [password, setPassword] = useState("");
  const [isCopied, setIsCopied] = useState(false);
  // The request that is out, if any. Its control waits for the answer: a second click on the
  // switch would ask for a second link.
  const [pending, setPending] = useState<"switch" | "password" | null>(null);
  const [failure, setFailure] = useState<string | null>(initialFailure);
  const confirm = useConfirm();
  const hasPassword = viewLink?.hasPassword ?? false;

  const change = (next: ViewLink | null) => {
    setIsCopied(false);
    onChange(next);
  };

  const switchTo = async (isOn: boolean) => {
    setFailure(null);
    if (isOn) {
      setPending("switch");
      createViewLink(playbookId, {})
        .then(({ viewLink: created }) => change(created))
        .catch(() => setFailure("The link could not be switched on. Try again."))
        .finally(() => setPending(null));
      return;
    }
    const isConfirmed = await confirm({
      title: "Switch the players' link off?",
      consequence:
        "The link you sent out stops working, and switching it on again makes a new one.",
      action: "Switch off",
    });
    if (!isConfirmed) return;
    setPending("switch");
    revokeViewLink(playbookId)
      .then(() => {
        change(null);
        setPassword("");
      })
      .catch(() => setFailure("The link could not be switched off. Try again."))
      .finally(() => setPending(null));
  };

  const savePassword = (next: string | null) => {
    setFailure(null);
    setPending("password");
    updateViewLink(playbookId, { password: next })
      .then(({ viewLink: updated }) => {
        change(updated);
        setPassword("");
      })
      .catch(() =>
        setFailure(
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

  const regenerate = async () => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: "Replace the players' link?",
      consequence: "The link you sent out stops working; the password stays.",
      action: "Replace link",
    });
    if (!isConfirmed) return;
    regenerateViewLink(playbookId)
      .then(({ viewLink: regenerated }) => change(regenerated))
      .catch(() => setFailure("The link could not be replaced. Try again."));
  };

  return (
    <section className="dialog-section">
      <div className="dialog-section-header">
        <h3>Players</h3>
        <Switch
          label="Players can view"
          subject="Link"
          isOn={viewLink !== null}
          isDisabled={pending === "switch"}
          onChange={(isOn) => void switchTo(isOn)}
        />
      </div>
      <p className="muted">
        Anyone with the link reads the published version, on a phone or on paper. No account is
        needed.
      </p>
      <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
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
              onClick={() =>
                copyToClipboard(
                  viewUrl(viewLink),
                  () => {
                    setIsCopied(true);
                    setFailure(null);
                  },
                  () => setFailure(COPY_REFUSED),
                )
              }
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
            <button
              type="button"
              className="button button-small button-quiet"
              onClick={() => void regenerate()}
            >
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
  const [failure, setFailure] = useState<string | null>(null);
  const joinRoleId = useId();
  // The role a coach is being given, while the Worker has not answered: their select shows it and
  // takes no second choice, which would be a second entry in the record.
  const [roleOnItsWay, setRoleOnItsWay] = useState<{
    readonly userId: string;
    readonly role: AssignableRole;
  } | null>(null);
  const confirm = useConfirm();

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

  const switchTo = async (isOn: boolean) => {
    setFailure(null);
    if (isOn) {
      setIsSwitching(true);
      createInviteLink(playbookId)
        .then(({ inviteLink }) => setInviteLink(inviteLink))
        .catch(() => setFailure("The invite link could not be switched on. Try again."))
        .finally(() => setIsSwitching(false));
      return;
    }
    const isConfirmed = await confirm({
      title: "Switch the invite link off?",
      consequence: "Coaches who already joined stay; the link stops working.",
      action: "Switch off",
    });
    if (!isConfirmed) return;
    setIsSwitching(true);
    revokeInviteLink(playbookId)
      .then(() => setInviteLink(null))
      .catch(() => setFailure("The invite link could not be switched off. Try again."))
      .finally(() => setIsSwitching(false));
  };

  // The coaches who joined keep their role; the link decides for the ones who join from now on.
  const setJoinRole = (role: InviteLink["role"]) => {
    setFailure(null);
    setIsSwitching(true);
    setInviteLinkRole(playbookId, { role })
      .then(({ inviteLink }) => setInviteLink(inviteLink))
      .catch(() => setFailure("The invite link could not be changed. Try again."))
      .finally(() => setIsSwitching(false));
  };

  const dropMember = async (member: Member) => {
    setFailure(null);
    const isInviting = state.status === "ready" && state.inviteLink !== null;
    const isConfirmed = await confirm({
      title: `Remove ${member.name} from "${title}"?`,
      ...(isInviting && {
        consequence: "The invite link is switched off too, so that they cannot join again with it.",
      }),
      action: "Remove",
      isDestructive: true,
    });
    if (!isConfirmed) return;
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
      .catch(() => setFailure(`${member.name} could not be removed. Try again.`));
  };

  // Taking the editing away asks first: of the two changes it is the one the coach will notice in
  // the middle of their work.
  const changeRole = async (member: Member, role: AssignableRole) => {
    setFailure(null);
    if (role === "viewer") {
      const isConfirmed = await confirm({
        title: `Make ${member.name} a viewer of "${title}"?`,
        consequence:
          "They read what is published and can no longer see or change the plays in Edit, or publish.",
        action: "Make viewer",
      });
      if (!isConfirmed) return;
    }
    setRoleOnItsWay({ userId: member.userId, role });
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
      .catch(() => setFailure(`The role of ${member.name} could not be changed. Try again.`))
      .finally(() => setRoleOnItsWay(null));
  };

  const handOverTo = async (member: Member) => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Make ${member.name} the owner of "${title}"?`,
      consequence: `You stay in it as an editor. From then on only ${member.name} can share, rename, or delete it.`,
      action: "Make owner",
    });
    if (!isConfirmed) return;
    transferPlaybook(playbookId, { userId: member.userId })
      .then(onTransferred)
      .catch(() => setFailure(`${member.name} could not be made the owner. Try again.`));
  };

  const inviteLink = state.status === "ready" ? state.inviteLink : null;

  return (
    <section className="dialog-section">
      <div className="dialog-section-header">
        <h3>Coaches</h3>
        <Switch
          label="Coaches can join"
          subject="Invite link"
          isOn={state.status === "ready" ? inviteLink !== null : null}
          isDisabled={isSwitching}
          onChange={(isOn) => void switchTo(isOn)}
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
      <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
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
            onClick={() =>
              copyToClipboard(
                inviteUrl(inviteLink),
                () => {
                  setIsCopied(true);
                  setFailure(null);
                },
                () => setFailure(COPY_REFUSED),
              )
            }
          >
            {isCopied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {inviteLink !== null && (
        <div className="link-option">
          <label htmlFor={joinRoleId}>Coaches join as</label>
          <RoleSelect
            id={joinRoleId}
            role={inviteLink.role}
            isDisabled={isSwitching}
            onChange={setJoinRole}
          />
          <span className="muted link-option-end">
            Works until {expiryFormat.format(inviteLink.expiresAt)}
          </span>
        </div>
      )}
      {state.status === "ready" && (
        <MemberList
          members={state.members}
          renderRole={(member) =>
            member.role !== "owner" && (
              <RoleSelect
                label={`Role of ${member.name}`}
                role={roleOnItsWay?.userId === member.userId ? roleOnItsWay.role : member.role}
                isDisabled={roleOnItsWay !== null}
                onChange={(role) => void changeRole(member, role)}
              />
            )
          }
          renderActions={(member) =>
            member.role !== "owner" && (
              <>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  onClick={() => void handOverTo(member)}
                >
                  Make owner
                </button>
                <button
                  type="button"
                  className="button button-small button-quiet"
                  onClick={() => void dropMember(member)}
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
