import { useEffect, useState } from "react";
import type {
  Member,
  Person,
  Playbook,
  PlaybookEvent,
  PublishedSnapshot,
} from "../../../shared/api";
import { isRoleAllowed, type Role } from "../../../shared/roles";
import { formatDay } from "../../published/format";
import { getEvents, getMembers, getSnapshot } from "../api";
import { useProfile } from "../profile/ProfileContext";
import { Dialog } from "../ui/Dialog";
import { describeEvent } from "./describeEvent";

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

const eventTimeFormat = new Intl.DateTimeFormat("en", { timeStyle: "short" });

// What a member cannot read off the playbook's own pages: who owns it, when it was created, when
// it was published, and, for its owner, what was done to it. The plays, the templates, and the
// editors are counted by the pages that list them, and a name stands only where it is not the
// reader's own.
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
  const day = formatDay(snapshot.publishedAt);
  const isByAnother = publishedBy !== null && publishedBy.handle !== readerHandle;
  return isByAnother ? `${day} by ${publishedBy.name}` : day;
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
        <dd>{formatDay(playbook.createdAt)}</dd>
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

type RecordDay = {
  readonly day: string;
  readonly events: readonly PlaybookEvent[];
};

// The events of each day under that day, so a line holds the hour and not the date again. They
// arrive the newest first, so the events of a day follow one another.
function groupByDay(events: readonly PlaybookEvent[]): readonly RecordDay[] {
  const days: { day: string; events: PlaybookEvent[] }[] = [];
  for (const event of events) {
    const day = formatDay(event.at);
    const last = days.at(-1);
    if (last !== undefined && last.day === day) last.events.push(event);
    else days.push({ day, events: [event] });
  }
  return days;
}

// What was done to the playbook and by whom, the newest first. Only its owner reads it.
function PlaybookRecord({ playbookId }: PlaybookRecordProps) {
  const { profile } = useProfile();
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
      <p className="record-note">Only you can see this. Edits to a play aren't listed.</p>
      {record.status === "idle" && record.events.length === 0 && (
        <p className="muted">No activity yet.</p>
      )}
      {groupByDay(record.events).map(({ day, events }) => (
        <section key={day}>
          <h4 className="record-day">{day}</h4>
          <ol className="record-list">
            {events.map((event) => (
              <li key={event.id} className="record-item">
                <time dateTime={new Date(event.at).toISOString()}>
                  {eventTimeFormat.format(event.at)}
                </time>
                <span>{describeEvent(event, profile.handle)}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {record.status === "loading" && <p className="muted">Loading…</p>}
      {record.status === "error" && (
        <p className="notice notice-error">
          Couldn't load the activity. Close this and open it again.
        </p>
      )}
      {record.earlier !== null && record.status !== "loading" && (
        <button type="button" className="button button-small record-more" onClick={showEarlier}>
          Show older
        </button>
      )}
    </section>
  );
}
