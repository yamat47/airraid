import { useEffect, useState } from "react";
import type {
  Member,
  Person,
  Playbook,
  PlaybookEvent,
  PublishedSnapshot,
} from "../../../shared/api";
import { isRoleAllowed, type Role } from "../../../shared/roles";
import { describePlayCount, formatDay } from "../../published/format";
import { getEvents, getMembers, getSnapshot } from "../api";
import { Dialog } from "../ui/Dialog";
import { describeEvent } from "./describeEvent";
import { ROLE_NAMES } from "./roleNames";

/** What the draft holds, for the coaches who read it. */
export type DraftCounts = {
  readonly plays: number;
  readonly hiddenPlays: number;
  readonly templates: number;
};

type InfoDialogProps = {
  readonly playbook: Playbook;
  readonly title: string;
  readonly role: Role;
  /** null for a viewer, who is not told what is not published. */
  readonly draft: DraftCounts | null;
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

type Published = {
  readonly snapshot: PublishedSnapshot | null;
  readonly publishedBy: Person | null;
};

type Details = {
  readonly members: readonly Member[];
  readonly published: Published;
};

type DetailsState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | ({ readonly status: "ready" } & Details);

const eventTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

// What the list of playbooks leaves out, so that it stays a list: who owns the playbook, when it
// was created and published and by whom, what it holds, and, for its owner, what was done to it.
export function InfoDialog({ playbook, title, role, draft, isOpen, onClose }: InfoDialogProps) {
  return (
    <Dialog title={`Details of "${title}"`} isOpen={isOpen} onClose={onClose}>
      {/* Mounted while open only, so every opening reads the playbook as it is then. */}
      {isOpen && <Info playbook={playbook} role={role} draft={draft} />}
    </Dialog>
  );
}

type InfoProps = Pick<InfoDialogProps, "playbook" | "role" | "draft">;

function describeDraft(draft: DraftCounts): string {
  const hidden = draft.hiddenPlays === 0 ? "" : ` (${draft.hiddenPlays} hidden from viewers)`;
  return `${describePlayCount(draft.plays)}${hidden}`;
}

function describePeople(members: readonly Member[]): string {
  const count = (role: Role) => members.filter((member) => member.role === role).length;
  const parts = ["1 owner"];
  const editors = count("editor");
  const viewers = count("viewer");
  if (editors > 0) parts.push(editors === 1 ? "1 editor" : `${editors} editors`);
  if (viewers > 0) parts.push(viewers === 1 ? "1 viewer" : `${viewers} viewers`);
  return parts.join(", ");
}

function describePublished({ snapshot, publishedBy }: Published): string {
  if (snapshot === null) return "Not published yet";
  const by = publishedBy === null ? "" : ` by ${publishedBy.name}`;
  return `${formatDay(snapshot.publishedAt)}${by}, ${describePlayCount(snapshot.items.length)}`;
}

function Info({ playbook, role, draft }: InfoProps) {
  const [state, setState] = useState<DetailsState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getMembers(playbook.id, controller.signal),
      getSnapshot(playbook.id, controller.signal),
    ])
      .then(([{ members }, published]) => setState({ status: "ready", members, published }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [playbook.id]);

  const owner =
    state.status === "ready" ? state.members.find((member) => member.role === "owner") : undefined;

  return (
    <>
      <dl className="info-list">
        <dt>Your role</dt>
        <dd>{ROLE_NAMES[role]}</dd>
        <dt>Created</dt>
        <dd>{formatDay(playbook.createdAt)}</dd>
        {draft !== null && (
          <>
            <dt>Plays</dt>
            <dd>{describeDraft(draft)}</dd>
            <dt>Templates</dt>
            <dd>{draft.templates}</dd>
          </>
        )}
        {state.status === "ready" && (
          <>
            {owner !== undefined && (
              <>
                <dt>Owner</dt>
                <dd>
                  {owner.name}
                  {owner.handle !== null && <span className="muted"> @{owner.handle}</span>}
                </dd>
              </>
            )}
            <dt>People with access</dt>
            <dd>{describePeople(state.members)}</dd>
            <dt>Published</dt>
            <dd>{describePublished(state.published)}</dd>
          </>
        )}
      </dl>
      {state.status === "loading" && <p className="muted">Loading…</p>}
      {state.status === "error" && (
        <p className="notice notice-error">
          Couldn't load the owner, people with access, and publish date. Close this and open it
          again.
        </p>
      )}
      {isRoleAllowed(role, "read-record") && <PlaybookRecord playbookId={playbook.id} />}
    </>
  );
}

type RecordState = {
  readonly events: readonly PlaybookEvent[];
  /** What to ask the next page with; null once the record is read to its start. */
  readonly earlier: number | null;
  readonly status: "loading" | "idle" | "error";
};

type PlaybookRecordProps = {
  readonly playbookId: string;
};

// What was done to the playbook and by whom, the newest first. Only its owner reads it.
function PlaybookRecord({ playbookId }: PlaybookRecordProps) {
  const [record, setRecord] = useState<RecordState>({
    events: [],
    earlier: null,
    status: "loading",
  });

  useEffect(() => {
    const controller = new AbortController();
    getEvents(playbookId, null, controller.signal)
      .then(({ events, earlier }) => setRecord({ events, earlier, status: "idle" }))
      .catch(() => {
        if (!controller.signal.aborted) setRecord({ events: [], earlier: null, status: "error" });
      });
    return () => controller.abort();
  }, [playbookId]);

  const showEarlier = () => {
    setRecord((current) => ({ ...current, status: "loading" }));
    getEvents(playbookId, record.earlier)
      .then(({ events, earlier }) =>
        setRecord((current) => ({
          events: [...current.events, ...events],
          earlier,
          status: "idle",
        })),
      )
      .catch(() => setRecord((current) => ({ ...current, status: "error" })));
  };

  return (
    <section className="dialog-section">
      <h3>Activity</h3>
      <p className="muted">
        Who did what in this playbook over the last year. Edits to a play's diagram, title, and
        notes aren't listed. Only you, as the owner, can see this.
      </p>
      {record.status === "idle" && record.events.length === 0 && (
        <p className="muted">No activity yet.</p>
      )}
      <ol className="record-list">
        {record.events.map((event) => (
          <li key={event.id} className="record-item">
            <time className="muted" dateTime={new Date(event.at).toISOString()}>
              {eventTimeFormat.format(event.at)}
            </time>
            <span>{describeEvent(event)}</span>
          </li>
        ))}
      </ol>
      {record.status === "loading" && <p className="muted">Loading…</p>}
      {record.status === "error" && (
        <p className="notice notice-error">
          Couldn't load the activity. Close this and open it again.
        </p>
      )}
      {record.earlier !== null && record.status !== "loading" && (
        <button type="button" className="button button-small" onClick={showEarlier}>
          Show older
        </button>
      )}
    </section>
  );
}
