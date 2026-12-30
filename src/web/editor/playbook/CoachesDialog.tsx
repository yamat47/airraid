import { useEffect, useState } from "react";
import type { Member } from "../../../shared/api";
import { getMembers, leavePlaybook } from "../api";
import { useProfile } from "../profile/ProfileContext";
import { Dialog } from "../ui/Dialog";
import { MemberList } from "./MemberList";

type OpenPlaybook = {
  readonly id: string;
  readonly title: string;
};

type CoachesDialogProps = {
  /** The playbook whose coaches are shown; null while the dialog is closed. */
  readonly playbook: OpenPlaybook | null;
  /** The user is no longer in the playbook, so the page that showed it has to let go of it. */
  readonly onLeft: () => void;
  readonly onClose: () => void;
};

type CoachesState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly members: readonly Member[] };

// What an editor and a viewer have where the owner has Share: who is in the playbook, and the way
// out of it. Sharing is the owner's, so nothing here invites or removes anyone but the coach
// themselves.
export function CoachesDialog({ playbook, onLeft, onClose }: CoachesDialogProps) {
  return (
    <Dialog
      title={playbook === null ? "" : `Coaches of "${playbook.title}"`}
      isOpen={playbook !== null}
      onClose={onClose}
    >
      {/* Mounted while open only, so every opening reads the members again. */}
      {playbook !== null && <Coaches key={playbook.id} playbook={playbook} onLeft={onLeft} />}
    </Dialog>
  );
}

type CoachesProps = {
  readonly playbook: OpenPlaybook;
  readonly onLeft: () => void;
};

function Coaches({ playbook, onLeft }: CoachesProps) {
  const { profile } = useProfile();
  const [state, setState] = useState<CoachesState>({ status: "loading" });
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getMembers(playbook.id, controller.signal)
      .then(({ members }) => setState({ status: "ready", members }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [playbook.id]);

  const leave = () => {
    const confirmed = window.confirm(
      `Leave "${playbook.title}"? It goes from your playbooks, and you need an invite link from its owner to come back.`,
    );
    if (!confirmed) return;
    setIsLeaving(true);
    leavePlaybook(playbook.id)
      .then(onLeft)
      .catch(() => {
        setIsLeaving(false);
        window.alert("You could not leave the playbook. Try again.");
      });
  };

  return (
    <section className="dialog-section">
      <p className="muted">
        Editors draw, tag, reorder, and delete plays, and publish. Viewers read what is published.
        The owner shares the playbook.
      </p>
      {state.status === "loading" && <p className="muted">Loading.</p>}
      {state.status === "error" && (
        <p className="notice notice-error">The coaches could not be loaded.</p>
      )}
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
                onClick={leave}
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
