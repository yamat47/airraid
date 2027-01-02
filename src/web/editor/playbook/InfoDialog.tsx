import { useEffect, useState } from "react";
import type { Member, Person, Playbook, PublishedSnapshot } from "../../../shared/api";
import type { Role } from "../../../shared/roles";
import { formatDayAndTime } from "../../published/format";
import { getMembers, getSnapshot } from "../api";
import { useProfile } from "../profile/ProfileContext";
import { Dialog } from "../ui/Dialog";

type InfoDialogProps = {
  readonly playbook: Playbook;
  readonly title: string;
  readonly role: Role;
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

type Published = {
  readonly snapshot: PublishedSnapshot | null;
  readonly publishedBy: Person | null;
};

type Details = {
  /** Read only for an editor: an owner is the owner. */
  readonly owner: Member | null;
  readonly published: Published;
};

type DetailsState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | ({ readonly status: "ready" } & Details);

// What a member cannot read off the playbook's own pages: who owns it, when it was created, and
// when it was published. The plays, the templates, and the editors are counted by the pages that
// list them, and a name stands only where it is not the reader's own.
export function InfoDialog({ playbook, title, role, isOpen, onClose }: InfoDialogProps) {
  return (
    <Dialog title={`Details of "${title}"`} isOpen={isOpen} onClose={onClose}>
      {/* Mounted while open only, so every opening reads the playbook as it is then. */}
      {isOpen && <Info playbook={playbook} role={role} />}
    </Dialog>
  );
}

type InfoProps = Pick<InfoDialogProps, "playbook" | "role">;

function describePublished({ snapshot, publishedBy }: Published, readerHandle: string): string {
  if (snapshot === null) return "Not published yet";
  const time = formatDayAndTime(snapshot.publishedAt);
  const isByAnother = publishedBy !== null && publishedBy.handle !== readerHandle;
  return isByAnother ? `${time} by ${publishedBy.name}` : time;
}

function Info({ playbook, role }: InfoProps) {
  const { profile } = useProfile();
  const [state, setState] = useState<DetailsState>({ status: "loading" });
  const isOwner = role === "owner";

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      isOwner ? null : getMembers(playbook.id, controller.signal),
      getSnapshot(playbook.id, controller.signal),
    ])
      .then(([answer, published]) => {
        const owner = answer?.members.find((member) => member.role === "owner") ?? null;
        setState({ status: "ready", owner, published });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [playbook.id, isOwner]);

  const owner = state.status === "ready" ? state.owner : null;

  return (
    <>
      <dl className="info-list">
        {isOwner && (
          <>
            <dt>Owner</dt>
            <dd>You</dd>
          </>
        )}
        {owner !== null && (
          <>
            <dt>Owner</dt>
            <dd>
              {owner.name}
              {owner.handle !== null && <span className="muted"> @{owner.handle}</span>}
            </dd>
          </>
        )}
        <dt>Created</dt>
        <dd>{formatDayAndTime(playbook.createdAt)}</dd>
        {state.status === "ready" && (
          <>
            <dt>Published</dt>
            <dd>{describePublished(state.published, profile.handle)}</dd>
          </>
        )}
      </dl>
      {state.status === "loading" && <p className="muted">Loading…</p>}
      {state.status === "error" && (
        <p className="notice notice-error">
          {isOwner
            ? "Couldn't load the publish date. Close this and open it again."
            : "Couldn't load the owner and the publish date. Close this and open it again."}
        </p>
      )}
    </>
  );
}
