import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type {
  DeletedPlaybook,
  Playbook,
  PlaybookListItem,
  PlaybookListResponse,
} from "../../../shared/api";
import { isAllowedIn } from "../../../shared/roles";
import { describePlayCount, formatDay } from "../../published/format";
import { thenRecord } from "../../usage/usage";
import { useDocumentTitle } from "../../useDocumentTitle";
import { usePopover } from "../../usePopover";
import { AppSidebar } from "../AppSidebar";
import {
  deletePlaybook,
  duplicatePlaybook,
  getPlaybooks,
  removeDeletedPlaybook,
  restorePlaybook,
} from "../api";
import { DeletedPlaybooks } from "../playbook/DeletedPlaybooks";
import { EditorsDialog } from "../playbook/EditorsDialog";
import { PlaybookSharing } from "../playbook/PlaybookSharing";
import { ROLE_NAMES } from "../playbook/roleNames";
import { createNewPlaybook, createSamplePlaybook } from "../starter/playbooks";
import { SAMPLE_PLAYS } from "../starter/plays";
import { useConfirm } from "../ui/Confirm";
import { FailureNotice } from "../ui/FailureNotice";
import { MoreIcon, PlusIcon } from "../ui/icons";

type ListState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | ({ readonly status: "ready" } & PlaybookListResponse);

// What a playbook is called until the user names it, which the editor asks for first.
const NEW_PLAYBOOK_TITLE = "Untitled playbook";

type PlaybookMenuItem = {
  readonly label: string;
  readonly isDestructive?: boolean;
  readonly isDisabled?: boolean;
  readonly run: () => void;
};

// What can be done with one playbook besides sharing it, behind one button: a row then carries
// the same two controls whatever the user's role allows.
function PlaybookMenu({
  title,
  items,
}: {
  readonly title: string;
  readonly items: readonly PlaybookMenuItem[];
}) {
  const menu = usePopover({ align: "end" });
  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label={`More actions for ${title}`}
        {...menu.triggerProps}
      >
        <MoreIcon />
      </button>
      <div className="popover menu" {...menu.popoverProps}>
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            className={item.isDestructive === true ? "menu-item menu-item-danger" : "menu-item"}
            disabled={item.isDisabled === true}
            onClick={() => {
              menu.close();
              item.run();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function Playbooks() {
  useDocumentTitle("Playbooks");
  const navigate = useNavigate();
  const [state, setState] = useState<ListState>({ status: "loading" });
  // What the page says while a request that creates a playbook is out, from the press on: the
  // request takes a moment on a slow connection, and a screen that stood still read as a press
  // that did nothing. A second click meanwhile would create a second playbook.
  const [creating, setCreating] = useState<string | null>(null);
  const isCreating = creating !== null;
  // The last thing asked for here that was not done.
  const [failure, setFailure] = useState<string | null>(null);
  const confirm = useConfirm();
  // The playbook an editor has the editors open of. The owner's Share dialog shows them too.
  const [editorsOfId, setEditorsOfId] = useState<string | null>(null);
  // The playbook whose Share dialog is open is in the address, so that another page can link to it.
  const [searchParams, setSearchParams] = useSearchParams();
  const sharedId = searchParams.get("share");
  const shared =
    state.status === "ready"
      ? state.playbooks.find(
          (playbook) =>
            playbook.id === sharedId && isAllowedIn(playbook, playbook.role, "manage-members"),
        )
      : undefined;
  const editorsOf =
    state.status === "ready"
      ? (state.playbooks.find((playbook) => playbook.id === editorsOfId) ?? null)
      : null;

  useEffect(() => {
    const controller = new AbortController();
    getPlaybooks(controller.signal)
      .then((list) => setState({ status: "ready", ...list }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  // The list as the Worker has it now: after a change that moves a playbook in or out of it.
  const reload = () =>
    getPlaybooks()
      .then((list) => setState({ status: "ready", ...list }))
      .catch(() => setState({ status: "error" }));

  // Opens a playbook that was created a moment ago in Edit. One the user is about to name opens
  // with its title as a field.
  const openCreated = (
    created: Promise<{ readonly playbook: Playbook }>,
    {
      waiting,
      failure: failureMessage,
      isNamedNext,
    }: { readonly waiting: string; readonly failure: string; readonly isNamedNext: boolean },
  ) => {
    setFailure(null);
    setCreating(waiting);
    created
      .then(({ playbook }) =>
        navigate(`/playbooks/${playbook.id}/edit`, { state: { isNew: isNamedNext } }),
      )
      .catch(() => {
        setCreating(null);
        setFailure(failureMessage);
      });
  };

  // The playbook exists before it has a name: it is created as it is and opened, and its title is
  // the first thing the editor offers to type.
  const addPlaybook = () => {
    openCreated(
      createNewPlaybook(NEW_PLAYBOOK_TITLE).then(
        thenRecord({ name: "playbook_created", start: "empty" }),
      ),
      {
        waiting: "Creating your playbook…",
        failure: "Couldn't create the playbook. Try again.",
        isNamedNext: true,
      },
    );
  };

  // A playbook to try the editor on: the user owns it like any other and changes or deletes it
  // freely.
  const addSamplePlaybook = () => {
    openCreated(
      createSamplePlaybook().then(thenRecord({ name: "playbook_created", start: "sample" })),
      {
        waiting: "Creating the sample playbook…",
        failure: "Couldn't create the sample playbook. Try again.",
        isNamedNext: false,
      },
    );
  };

  // The copy is the user's own and opens like a new playbook, its title ready to be changed.
  const duplicate = (playbook: PlaybookListItem) => {
    openCreated(
      duplicatePlaybook(playbook.id).then(thenRecord({ name: "playbook_created", start: "copy" })),
      {
        waiting: `Duplicating "${playbook.title}"…`,
        failure: `Couldn't duplicate "${playbook.title}". Try again.`,
        isNamedNext: true,
      },
    );
  };

  const forget = (playbookId: string) => {
    setState((current) =>
      current.status === "ready"
        ? { ...current, playbooks: current.playbooks.filter((p) => p.id !== playbookId) }
        : current,
    );
  };

  const closeSharing = () => setSearchParams({}, { replace: true });

  // The list is read again for the role the user has in the playbook now.
  const handleTransferred = () => {
    closeSharing();
    void reload();
  };

  // Deleting can be taken back for 30 days, and still asks: the other members lose the playbook
  // and the view link stops at once.
  const removePlaybook = async (playbook: PlaybookListItem) => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Delete "${playbook.title}"?`,
      consequence:
        "Everyone it's shared with will lose access, and its links will stop working. You can restore it from the trash within 30 days.",
      action: "Delete",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    deletePlaybook(playbook.id)
      .then(reload)
      .catch(() => setFailure(`Couldn't delete "${playbook.title}". Try again.`));
  };

  const restore = (playbook: DeletedPlaybook) => {
    setFailure(null);
    restorePlaybook(playbook.id)
      .then(reload)
      .catch(() => setFailure(`Couldn't restore "${playbook.title}". Try again.`));
  };

  const removeForever = async (playbook: DeletedPlaybook) => {
    setFailure(null);
    const isConfirmed = await confirm({
      title: `Permanently delete "${playbook.title}" and all its plays?`,
      consequence: "This can't be undone.",
      action: "Delete permanently",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    removeDeletedPlaybook(playbook.id)
      .then(reload)
      .catch(() => setFailure(`Couldn't delete "${playbook.title}". Try again.`));
  };

  const isEmpty = state.status === "ready" && state.playbooks.length === 0;

  const addButton = (
    <button
      type="button"
      className="button button-small button-primary button-with-icon"
      disabled={isCreating}
      onClick={addPlaybook}
    >
      <PlusIcon />
      New playbook
    </button>
  );

  return (
    <>
      <AppSidebar />
      <main className="page">
        <div className="page-title-row">
          <h1>Playbooks</h1>
          {state.status === "ready" && state.playbooks.length > 0 && addButton}
        </div>
        <FailureNotice message={failure} onDismiss={() => setFailure(null)} />
        {/* The empty list says it under its own buttons, where the press was. */}
        {!isEmpty && (
          <div role="status">{creating !== null && <p className="muted">{creating}</p>}</div>
        )}
        {shared !== undefined && (
          <PlaybookSharing
            key={shared.id}
            playbookId={shared.id}
            title={shared.title}
            onTransferred={handleTransferred}
            onClose={closeSharing}
          />
        )}
        <EditorsDialog
          playbook={editorsOf}
          onLeft={() => {
            if (editorsOfId !== null) forget(editorsOfId);
            setEditorsOfId(null);
          }}
          onClose={() => setEditorsOfId(null)}
        />
        {state.status === "loading" && <p className="muted">Loading your playbooks…</p>}
        {state.status === "error" && (
          <p className="notice notice-error">Couldn't load your playbooks. Reload the page.</p>
        )}
        {isEmpty && (
          <div className="empty">
            <h2>No playbooks yet</h2>
            <p>Create your first playbook, or start with the sample.</p>
            <div className="empty-actions">
              {addButton}
              <button
                type="button"
                className="button button-small"
                disabled={isCreating}
                onClick={addSamplePlaybook}
              >
                Try the sample playbook
              </button>
            </div>
            <p className="empty-note" role="status">
              {creating ??
                `The sample has ${SAMPLE_PLAYS.length} plays. Change anything you like to see how the editor works.`}
            </p>
          </div>
        )}
        {state.status === "ready" && state.playbooks.length > 0 && (
          <ul className="playbook-list">
            {/* The names of the columns are for the eye: a screen reader gets them with each
                value, in the row. */}
            <li className="playbook-item playbook-columns playbook-list-head" aria-hidden="true">
              <span>Title</span>
              <span>Status</span>
              <span>Plays</span>
              <span>Updated</span>
            </li>
            {state.playbooks.map((playbook) => (
              <li key={playbook.id} className="playbook-item playbook-columns">
                <Link to={`/playbooks/${playbook.id}`} className="playbook-link">
                  <span className="playbook-title">{playbook.title}</span>
                  {/* Whose the playbook is shows only where it is somebody else's: a user's own
                      need no name on them. */}
                  <span className="muted">
                    {[
                      playbook.role !== "owner" && `Owned by ${playbook.owner.name}`,
                      playbook.code !== null && `Code ${playbook.code}`,
                    ]
                      .filter((part) => part !== false)
                      .join(" · ")}
                  </span>
                  <span className="muted playbook-meta">
                    {describePlayCount(playbook.playCount)} · {formatDay(playbook.updatedAt)}
                  </span>
                </Link>
                <span className="playbook-cell">
                  {playbook.suspendedAt !== null ? (
                    <span className="status status-stopped">Suspended</span>
                  ) : playbook.publishedAt === null ? (
                    <span className="status">Draft</span>
                  ) : (
                    <span className="status status-live">Published</span>
                  )}
                </span>
                <span className="playbook-cell muted">
                  <span className="visually-hidden">Plays: </span>
                  {playbook.playCount}
                </span>
                <span className="playbook-cell muted">
                  <span className="visually-hidden">Updated </span>
                  {formatDay(playbook.updatedAt)}
                </span>
                <span className="playbook-actions">
                  {playbook.role !== "owner" && (
                    <span className="member-role">{ROLE_NAMES[playbook.role]}</span>
                  )}
                  <PlaybookMenu
                    title={playbook.title}
                    items={[
                      isAllowedIn(playbook, playbook.role, "manage-members") && {
                        label: "Share",
                        run: () => setSearchParams({ share: playbook.id }),
                      },
                      isAllowedIn(playbook, playbook.role, "leave-playbook") && {
                        label: "Editors",
                        run: () => setEditorsOfId(playbook.id),
                      },
                      isAllowedIn(playbook, playbook.role, "duplicate-playbook") && {
                        label: "Duplicate",
                        isDisabled: isCreating,
                        run: () => duplicate(playbook),
                      },
                      isAllowedIn(playbook, playbook.role, "delete-playbook") && {
                        label: "Delete",
                        isDestructive: true,
                        run: () => void removePlaybook(playbook),
                      },
                    ].filter((item) => item !== false)}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
        {state.status === "ready" && (
          <DeletedPlaybooks
            deletedPlaybooks={state.deletedPlaybooks}
            onRestore={restore}
            onDeleteForever={(playbook) => void removeForever(playbook)}
          />
        )}
      </main>
    </>
  );
}
