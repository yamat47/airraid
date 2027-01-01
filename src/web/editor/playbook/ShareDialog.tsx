import { type FormEvent, useEffect, useId, useState } from "react";
import {
  type InviteLink,
  type Member,
  type PublishedSnapshot,
  VIEW_PASSWORD_MAX_LENGTH,
  VIEW_PASSWORD_MIN_LENGTH,
  type ViewLink,
} from "../../../shared/api";
import { isOpenIn } from "../../../shared/roles";
import { describePlayCount, formatDay } from "../../published/format";
import { recordUsage, thenRecord } from "../../usage/usage";
import {
  createInviteLink,
  createViewLink,
  getInviteLink,
  getMembers,
  regenerateViewLink,
  removeMember,
  revokeInviteLink,
  revokeViewLink,
  transferPlaybook,
  updateViewLink,
} from "../api";
import { useConfirm } from "../ui/Confirm";
import { Dialog } from "../ui/Dialog";
import { FailureNotice } from "../ui/FailureNotice";
import { MemberList } from "./MemberList";
import { usePlaybookPlace } from "./place";

type ShareDialogProps = {
  readonly playbookId: string;
  readonly title: string;
  /** What is published, which is what a viewer sees. */
  readonly snapshot: PublishedSnapshot | null;
  /** The view link, which the page holds: its banner offers the same link. */
  readonly viewLink: ViewLink | null;
  readonly onViewLinkChange: (viewLink: ViewLink | null) => void;
  /** The playbook has another owner now, so this dialog is no longer the user's. */
  readonly onTransferred: () => void;
  readonly isOpen: boolean;
  /**
   * The dialog was opened because the browser refused to copy the view link somewhere else:
   * it opens saying so, over the field to copy from by hand.
   */
  readonly wasCopyRefused?: boolean;
  readonly onClose: () => void;
};

type EditorsState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | {
      readonly status: "ready";
      readonly inviteLink: InviteLink | null;
      readonly members: readonly Member[];
    };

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

const COPY_REFUSED = "Couldn't copy the link. Select it and copy it yourself.";

// The owner's sharing dialog (PRD 3.4 and 3.6), in the two parts a file is shared in. Anyone with
// the view link reads the published version, without an account. The editors join through the
// invite link and are in the playbook by name. Each link is there while its switch is on. Where
// the place has nobody to share with (the sample), the dialog shows what sharing is and its
// switches do not move.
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
  const place = usePlaybookPlace();
  const canManageLink = isOpenIn(place.kind, "manage-view-link");
  const canManageMembers = isOpenIn(place.kind, "manage-members");

  return (
    <Dialog title={`Share "${title}"`} isOpen={isOpen} onClose={onClose}>
      {!(canManageLink && canManageMembers) && (
        <p className="notice">Sharing is off in the sample playbook.</p>
      )}
      <p className="dialog-status muted">
        {snapshot === null
          ? "Nothing is published yet. Viewers will see the playbook once you publish it."
          : `Published ${formatDay(snapshot.publishedAt)}, ${describePlayCount(snapshot.items.length)}. Viewers see this version.`}
      </p>
      {/* Both are mounted while open only. Every opening then reads the members and the invite
          link again, and finds no password typed, "Copied", or failure left from the last one. */}
      {isOpen && (
        <>
          <LinkSection
            playbookId={playbookId}
            viewLink={viewLink}
            initialFailure={wasCopyRefused ? COPY_REFUSED : null}
            isOpenHere={canManageLink}
            onChange={onViewLinkChange}
          />
          <EditorsSection
            playbookId={playbookId}
            title={title}
            isOpenHere={canManageMembers}
            onTransferred={onTransferred}
          />
        </>
      )}
    </Dialog>
  );
}

type SwitchProps = {
  /** What the switch turns on and off: "View link", "Invite link". */
  readonly label: string;
  /** Null until it is known, which a switch that is read with the people is not at first. */
  readonly isOn: boolean | null;
  readonly isDisabled: boolean;
  readonly onChange: (isOn: boolean) => void;
};

// The state is in words beside the switch, because which end of it is "on" is not something its
// two colors say. The words are for the eye: the switch itself tells a screen reader its state.
// While the state is not known there are no words, so that the dialog never says "off" of a link
// that is on.
function Switch({ label, isOn, isDisabled, onChange }: SwitchProps) {
  return (
    <>
      {isOn !== null && (
        <span className="switch-state" aria-hidden="true">
          {label} {isOn ? "on" : "off"}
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

type LinkSectionProps = {
  readonly playbookId: string;
  readonly viewLink: ViewLink | null;
  /** What the group says could not be done as it opens, if anything. */
  readonly initialFailure: string | null;
  /** Whether the place the playbook is in has a view link to turn on. */
  readonly isOpenHere: boolean;
  /** The link after a change the Worker confirmed; null once it is switched off. */
  readonly onChange: (viewLink: ViewLink | null) => void;
};

// Viewing by link (PRD 3.6): the link anyone opens, the password on it, and replacing it. The
// link exists while the switch is on; switching it off revokes it.
function LinkSection({
  playbookId,
  viewLink,
  initialFailure,
  isOpenHere,
  onChange,
}: LinkSectionProps) {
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
        .then(thenRecord({ name: "view_link_created" }))
        .then(({ viewLink: created }) => change(created))
        .catch(() => setFailure("Couldn't turn on the view link. Try again."))
        .finally(() => setPending(null));
      return;
    }
    const isConfirmed = await confirm({
      title: "Turn off the view link?",
      consequence: "The link you shared will stop working. Turning it back on creates a new link.",
      action: "Turn off",
    });
    if (!isConfirmed) return;
    setPending("switch");
    revokeViewLink(playbookId)
      .then(() => {
        change(null);
        setPassword("");
      })
      .catch(() => setFailure("Couldn't turn off the view link. Try again."))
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
            ? "Couldn't remove the password. Try again."
            : "Couldn't set the password. Try again.",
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
      title: "Replace the view link?",
      consequence: "The link you shared will stop working. The password stays the same.",
      action: "Replace link",
    });
    if (!isConfirmed) return;
    regenerateViewLink(playbookId)
      .then(({ viewLink: regenerated }) => change(regenerated))
      .catch(() => setFailure("Couldn't replace the link. Try again."));
  };

  return (
    <section className="dialog-section">
      <div className="dialog-section-header">
        <h3>Anyone with the link</h3>
        <Switch
          label="View link"
          isOn={viewLink !== null}
          isDisabled={pending === "switch" || !isOpenHere}
          onChange={(isOn) => void switchTo(isOn)}
        />
      </div>
      <p className="muted">
        They can view the published version on a phone, or print it. No account needed.
      </p>
      <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
      {viewLink !== null && (
        <>
          <div className="link-row">
            <input
              className="link-url"
              readOnly
              value={viewUrl(viewLink)}
              aria-label="View link URL"
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="button button-small"
              onClick={() =>
                copyToClipboard(
                  viewUrl(viewLink),
                  () => {
                    recordUsage({ name: "link_copied", link: "view" });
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
              placeholder={hasPassword ? "New password" : "No password"}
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
            <span className="muted">If the link gets out, you can replace it.</span>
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

type EditorsSectionProps = {
  readonly playbookId: string;
  readonly title: string;
  /** Whether the place the playbook is in has editors to invite. */
  readonly isOpenHere: boolean;
  readonly onTransferred: () => void;
};

// The editors (PRD 3.4): the invite link, there while its switch is on, and who has joined.
function EditorsSection({ playbookId, title, isOpenHere, onTransferred }: EditorsSectionProps) {
  const [state, setState] = useState<EditorsState>({ status: "loading" });
  const [isCopied, setIsCopied] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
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
        .then(thenRecord({ name: "invite_link_created" }))
        .then(({ inviteLink }) => setInviteLink(inviteLink))
        .catch(() => setFailure("Couldn't turn on the invite link. Try again."))
        .finally(() => setIsSwitching(false));
      return;
    }
    const isConfirmed = await confirm({
      title: "Turn off the invite link?",
      consequence: "The link will stop working. People who already joined stay in the playbook.",
      action: "Turn off",
    });
    if (!isConfirmed) return;
    setIsSwitching(true);
    revokeInviteLink(playbookId)
      .then(() => setInviteLink(null))
      .catch(() => setFailure("Couldn't turn off the invite link. Try again."))
      .finally(() => setIsSwitching(false));
  };

  const dropMember = async (member: Member) => {
    setFailure(null);
    const isInviting = state.status === "ready" && state.inviteLink !== null;
    const isConfirmed = await confirm({
      title: `Remove ${member.name} from "${title}"?`,
      ...(isInviting && {
        consequence: "The invite link will be turned off too, so they can't use it to rejoin.",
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
      .catch(() => setFailure(`Couldn't remove ${member.name}. Try again.`));
  };

  const handOverTo = async (member: Member) => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Make ${member.name} the owner of "${title}"?`,
      consequence: `You'll stay in the playbook as an editor. After this, only ${member.name} can share, rename, or delete it.`,
      action: "Make owner",
    });
    if (!isConfirmed) return;
    transferPlaybook(playbookId, { userId: member.userId })
      .then(onTransferred)
      .catch(() => setFailure(`Couldn't make ${member.name} the owner. Try again.`));
  };

  const inviteLink = state.status === "ready" ? state.inviteLink : null;

  return (
    <section className="dialog-section">
      <div className="dialog-section-header">
        <h3>Editors</h3>
        <Switch
          label="Invite link"
          isOn={state.status === "ready" ? inviteLink !== null : null}
          isDisabled={isSwitching || !isOpenHere}
          onChange={(isOn) => void switchTo(isOn)}
        />
      </div>
      <p className="muted">
        Anyone who opens the invite link and signs in becomes an editor. Editors can draw, tag,
        reorder, delete, and publish plays.
      </p>
      {state.status === "loading" && <p className="muted">Loading…</p>}
      {state.status === "error" && (
        <p className="notice notice-error">
          Couldn't load the editors. Close this and open it again.
        </p>
      )}
      <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
      {inviteLink !== null && (
        <div className="link-row">
          <input
            className="link-url"
            readOnly
            value={inviteUrl(inviteLink)}
            aria-label="Invite link URL"
            onFocus={(event) => event.target.select()}
          />
          <button
            type="button"
            className="button button-small"
            onClick={() =>
              copyToClipboard(
                inviteUrl(inviteLink),
                () => {
                  recordUsage({ name: "link_copied", link: "invite" });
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
          <span className="muted">Expires {formatDay(inviteLink.expiresAt)}</span>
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
