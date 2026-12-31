import { useEffect, useState } from "react";
import type { Member } from "../../../shared/api";
import { getMembers, leavePlaybook } from "../api";
import { useProfile } from "../profile/ProfileContext";
import { useConfirm } from "../ui/Confirm";
import { Dialog } from "../ui/Dialog";
import { FailureNotice } from "../ui/FailureNotice";
import { MemberList } from "./MemberList";

type OpenPlaybook = {
  readonly id: string;
  readonly title: string;
};

type PeopleDialogProps = {
  /** The playbook whose people are shown; null while the dialog is closed. */
  readonly playbook: OpenPlaybook | null;
  /**
   * What the page has to finish while the user is still in the playbook, asked once they have
   * said they leave. It answers whether they can: Edit saves what is unsaved first, since the
   * Worker takes nothing from someone who has left.
   */
  readonly beforeLeave?: () => Promise<boolean>;
  /** The user is no longer in the playbook, so the page that showed it has to let go of it. */
  readonly onLeft: () => void;
  readonly onClose: () => void;
};

type PeopleState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly members: readonly Member[] };

// What an editor and a viewer have where the owner has Share: who is in the playbook, and the way
// out of it. Sharing is the owner's, so nothing here invites or removes anyone but the reader
// themselves.
export function PeopleDialog({ playbook, beforeLeave, onLeft, onClose }: PeopleDialogProps) {
  return (
    <Dialog
      title={playbook === null ? "" : `People with access to "${playbook.title}"`}
      isOpen={playbook !== null}
      onClose={onClose}
    >
      {/* Mounted while open only, so every opening reads the members again. */}
      {playbook !== null && (
        <People
          key={playbook.id}
          playbook={playbook}
          {...(beforeLeave !== undefined && { beforeLeave })}
          onLeft={onLeft}
        />
      )}
    </Dialog>
  );
}

type PeopleProps = {
  readonly playbook: OpenPlaybook;
  readonly beforeLeave?: () => Promise<boolean>;
  readonly onLeft: () => void;
};

function People({ playbook, beforeLeave, onLeft }: PeopleProps) {
  const { profile } = useProfile();
  const [state, setState] = useState<PeopleState>({ status: "loading" });
  const [isLeaving, setIsLeaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const confirm = useConfirm();

  useEffect(() => {
    const controller = new AbortController();
    getMembers(playbook.id, controller.signal)
      .then(({ members }) => setState({ status: "ready", members }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [playbook.id]);

  const leave = async () => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Leave "${playbook.title}"?`,
      consequence:
        "It will be removed from your playbooks. To rejoin, you'll need an invite link from its owner.",
      action: "Leave",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    setIsLeaving(true);
    if (beforeLeave !== undefined && !(await beforeLeave())) {
      setIsLeaving(false);
      return;
    }
    leavePlaybook(playbook.id)
      .then(onLeft)
      .catch(() => {
        setIsLeaving(false);
        setFailure("Couldn't leave the playbook. Try again.");
      });
  };

  return (
    <section className="dialog-section">
      <p className="muted">
        Editors can draw, tag, reorder, delete, and publish plays. Viewers can only view the
        published version. The owner manages sharing.
      </p>
      {state.status === "loading" && <p className="muted">Loading…</p>}
      {state.status === "error" && (
        <p className="notice notice-error">
          Couldn't load the people with access. Close this and open it again.
        </p>
      )}
      <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
      {state.status === "ready" && (
        <MemberList
          members={state.members}
          renderActions={(member) =>
            member.userId === profile.id &&
            member.role !== "owner" && (
              <button
                type="button"
                className="button button-small button-quiet"
                disabled={isLeaving}
                onClick={() => void leave()}
              >
                Leave
              </button>
            )
          }
        />
      )}
    </section>
  );
}
