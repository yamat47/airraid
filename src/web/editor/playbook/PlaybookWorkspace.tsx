import { migratePlayData, type PlayData } from "@yamat47/playmaker";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  type DeletedPlay,
  PLAY_TITLE_MAX_LENGTH,
  type Play,
  type Playbook,
  type PublishedSnapshot,
  type Tag,
} from "../../../shared/api";
import { hasUnpublishedChanges, publishablePlays } from "../../../shared/publishing";
import { isRoleAllowed, type Role } from "../../../shared/roles";
import { AppHeader } from "../AppHeader";
import {
  ApiError,
  createPlay,
  deletePlay,
  deletePlayForever,
  getPlaybook,
  getSnapshot,
  renamePlaybook,
  reorderPlays,
  restorePlay,
  setPlayHidden,
} from "../api";
import { PlusIcon } from "../ui/icons";
import { ModeSwitch } from "./ModeSwitch";
import { PlaybookSwitcher } from "./PlaybookSwitcher";
import { PlaybookTitle } from "./PlaybookTitle";
import { type LoadedPlay, PlayDiagram } from "./PlayDiagram";
import { PlayHeader } from "./PlayHeader";
import { PlayNotes } from "./PlayNotes";
import { PlayRail } from "./PlayRail";
import { SaveStatus } from "./SaveStatus";
import { usePlaybookTags } from "./usePlaybookTags";
import { type PlayChanges, usePlaySaver } from "./usePlaySaver";
import { usePublish } from "./usePublish";

type PlaybookWorkspaceProps = {
  readonly playbook: Playbook;
  readonly role: Role;
  /** The plays as loaded; from here on the page owns them. */
  readonly initialPlays: readonly Play[];
  readonly initialDeletedPlays: readonly DeletedPlay[];
  readonly initialTags: readonly Tag[];
  readonly initialPlayTagIds: Readonly<Record<string, readonly string[]>>;
  /** The playbook was created a moment ago, so its title opens as a field to type the name into. */
  readonly isNew: boolean;
};

// What a play is called until the coach names it.
const NEW_PLAY_TITLE = "Untitled play";

function toLoaded(play: Play | undefined): LoadedPlay | null {
  return play === undefined ? null : { playId: play.id, data: play.data };
}

// The title under which a local copy is kept next to (or in place of) another editor's play.
function copyTitleOf(title: string): string {
  return `${title.slice(0, PLAY_TITLE_MAX_LENGTH - " (copy)".length)} (copy)`;
}

function insertAfter(plays: readonly Play[], play: Play, afterId: string): Play[] {
  const index = plays.findIndex((p) => p.id === afterId);
  const next = plays.filter((p) => p.id !== play.id);
  next.splice(index === -1 ? next.length : index + 1, 0, play);
  return next;
}

// The plays in the order of `playIds`. A play the order does not name goes to the end, where the
// Worker puts a play it has just added.
function orderedBy(plays: readonly Play[], playIds: readonly string[]): Play[] {
  const rank = (play: Play) => {
    const index = playIds.indexOf(play.id);
    return index === -1 ? playIds.length : index;
  };
  return [...plays].sort((a, b) => rank(a) - rank(b));
}

// Edit: the draft of a playbook. The header, the rail, and the open play (its title, its diagram,
// its notes), with the saver that ties them to the API. Publishing from here makes the draft what
// the players see and goes to View, which shows it.
export function PlaybookWorkspace({
  playbook,
  role,
  initialPlays,
  initialDeletedPlays,
  initialTags,
  initialPlayTagIds,
  isNew,
}: PlaybookWorkspaceProps) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(playbook.title);
  const [plays, setPlays] = useState<readonly Play[]>(initialPlays);
  const [deletedPlays, setDeletedPlays] = useState<readonly DeletedPlay[]>(initialDeletedPlays);
  const [loaded, setLoaded] = useState<LoadedPlay | null>(() => toLoaded(initialPlays[0]));
  const [notice, setNotice] = useState<string | null>(null);
  const [isAddingPlay, setIsAddingPlay] = useState(false);
  const publisher = usePublish(playbook.id);
  const tagging = usePlaybookTags({
    playbookId: playbook.id,
    initialTags,
    initialPlayTagIds,
    onFailure: setNotice,
  });
  // Undefined until the Worker answered, and left so when it did not: the badge then stays off
  // rather than claiming either way, and publishing still works.
  const [snapshot, setSnapshot] = useState<PublishedSnapshot | null | undefined>(undefined);
  // The order the Worker holds, as far as this page knows: the one loaded, read again, or last
  // accepted. A move that cannot be saved goes back to it.
  const savedOrderRef = useRef<readonly string[]>(initialPlays.map((play) => play.id));
  // One order request at a time. Two that are out together can be applied in either order, and the
  // rail would then show an order the Worker does not have.
  const orderQueueRef = useRef<{ isSending: boolean; wanted: readonly string[] | null }>({
    isSending: false,
    wanted: null,
  });
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getSnapshot(playbook.id, controller.signal)
      .then((response) => setSnapshot(response.snapshot))
      .catch(() => {});
    return () => controller.abort();
  }, [playbook.id]);

  const saver = usePlaySaver({
    onSaved: (saved) => {
      setPlays((current) =>
        current.map((play) =>
          play.id === saved.id
            ? { ...play, version: saved.version, updatedAt: saved.updatedAt }
            : play,
        ),
      );
    },
    onConflict: (local, server) => {
      void resolveConflict(local, server);
    },
    onGone: (local) => {
      void keepDeletedPlay(local);
    },
  });

  const selectedPlay = plays.find((play) => play.id === loaded?.playId) ?? null;
  const hasChanges =
    snapshot !== undefined &&
    hasUnpublishedChanges(
      publishablePlays({ plays, tags: tagging.tags, playTagIds: tagging.playTagIds }),
      snapshot?.items ?? null,
    );

  // Runs when the answer arrives, so it is an effect event: it reads the list and the shown play of
  // the latest render, not of the render that sent the request. A local play is kept unless the
  // Worker's row is ahead of it: at the same version it may hold edits still on their way, and
  // ahead of the row it holds a save that landed after the row was read. The diagram reloads only
  // when the play it shows was replaced, so it never drops strokes the list still has.
  const applyServerPlays = useEffectEvent((serverPlays: readonly Play[]) => {
    const merged = serverPlays.map((serverPlay) => {
      const localPlay = plays.find((play) => play.id === serverPlay.id);
      return localPlay !== undefined && localPlay.version >= serverPlay.version
        ? localPlay
        : serverPlay;
    });
    savedOrderRef.current = merged.map((play) => play.id);
    setPlays(merged);
    const shown = merged.find((play) => play.id === loaded?.playId);
    if (shown === undefined) setLoaded(toLoaded(merged[0]));
    else if (!plays.includes(shown)) setLoaded(toLoaded(shown));
  });

  // The list on the screen is the one loaded with the page. It is read again when the Worker says
  // the order does not match (another editor added or deleted a play).
  const refreshPlays = async (): Promise<boolean> => {
    try {
      const response = await getPlaybook(playbook.id);
      applyServerPlays(response.plays);
      tagging.replace(response.tags, response.playTagIds);
      return true;
    } catch {
      return false;
    }
  };

  // Sends the order, or leaves it for the request that is out to send when it answers, so the
  // Worker gets the orders one after the other and ends on the last one.
  const saveOrder = async (playIds: readonly string[], failureNotice: string) => {
    const queue = orderQueueRef.current;
    queue.wanted = playIds;
    if (queue.isSending) return;
    queue.isSending = true;
    try {
      while (queue.wanted !== null) {
        const sending = queue.wanted;
        queue.wanted = null;
        await reorderPlays(playbook.id, { playIds: [...sending] });
        savedOrderRef.current = sending;
      }
    } catch (error) {
      queue.wanted = null;
      const isMismatch = error instanceof ApiError && error.code === "play_ids_mismatch";
      if (isMismatch && (await refreshPlays())) return;
      // The rail goes back to the order the Worker holds: it would otherwise show one that a
      // reload, another coach, and the players never see.
      setPlays((current) => orderedBy(current, savedOrderRef.current));
      setNotice(failureNotice);
    } finally {
      queue.isSending = false;
    }
  };

  const updatePlay = (playId: string, changes: PlayChanges) => {
    const current = plays.find((play) => play.id === playId);
    if (current === undefined) return;
    setPlays((list) => list.map((play) => (play.id === playId ? { ...play, ...changes } : play)));
    saver.scheduleSave(current, changes);
  };

  const handleDiagramChange = (playId: string, data: PlayData) => {
    updatePlay(playId, { data });
  };

  // "Conflicts" in docs/design.md: the other editor's row takes the place of this play, and the
  // local copy follows it as a new play, so neither coach loses work. This runs when the save
  // answers, so the list is updated through the current state; `plays` (the list as of the latest
  // render, since the saver calls back through an effect event) lends only its ids to the reorder,
  // which the Worker rejects if they went stale.
  const resolveConflict = async (local: Play, server: Play) => {
    setPlays((current) => current.map((play) => (play.id === server.id ? server : play)));
    setLoaded((current) => (current?.playId === server.id ? toLoaded(server) : current));
    const copyTitle = copyTitleOf(local.title);
    let copy: Play;
    try {
      const copyRequest = { title: copyTitle, notes: local.notes, data: local.data };
      copy = (await createPlay(playbook.id, copyRequest)).play;
    } catch {
      setNotice(
        `Another coach saved "${server.title}" first, and your version could not be kept as a copy.`,
      );
      return;
    }
    setPlays((current) => insertAfter(current, copy, server.id));
    setNotice(
      `Another coach saved "${server.title}" first. Your version is kept as "${copyTitle}".`,
    );
    await saveOrder(
      insertAfter(plays, copy, server.id).map((play) => play.id),
      `Another coach saved "${server.title}" first. Your version is kept as "${copyTitle}" at the end of the list; its place could not be saved.`,
    );
  };

  // The new title shows at once and goes back if the Worker does not take it.
  const renameTo = (next: string) => {
    const previous = title;
    setTitle(next);
    renamePlaybook(playbook.id, { title: next }).catch(() => {
      setTitle(previous);
      setNotice(`The playbook could not be renamed to "${next}". Try again.`);
    });
  };

  // A save found its play gone: another coach deleted it while this page still showed it. The rule
  // is the one of a conflict: the local copy is kept as a new play, so neither coach's work is
  // decided by the other. When the copy cannot be made either, the playbook itself is out of reach.
  const keepDeletedPlay = async (local: Play) => {
    // The play leaves the list before the copy is asked for: an edit typed into it meanwhile
    // would find it gone a second time and leave a second copy.
    setPlays((current) => current.filter((play) => play.id !== local.id));
    setLoaded((current) => (current?.playId === local.id ? null : current));
    const copyTitle = copyTitleOf(local.title);
    try {
      const copyRequest = { title: copyTitle, notes: local.notes, data: local.data };
      const { play: copy } = await createPlay(playbook.id, copyRequest);
      setPlays((current) => [...current, copy]);
      setLoaded((current) => current ?? toLoaded(copy));
      setNotice(`Another coach deleted "${local.title}". Your version is kept as "${copyTitle}".`);
    } catch {
      setLoaded((current) => current ?? toLoaded(plays.find((play) => play.id !== local.id)));
      setNotice(
        `"${local.title}" is no longer in this playbook, and your version could not be kept as a copy.`,
      );
    }
  };

  const selectPlay = (playId: string) => {
    if (playId === loaded?.playId) return;
    setLoaded(toLoaded(plays.find((play) => play.id === playId)));
  };

  const addPlay = () => {
    setIsAddingPlay(true);
    createPlay(playbook.id, {
      title: NEW_PLAY_TITLE,
      notes: "",
      data: migratePlayData({}),
    })
      .then(({ play }) => {
        setPlays((current) => [...current, play]);
        setLoaded(toLoaded(play));
      })
      .catch(() => setNotice("The play could not be added. Try again."))
      .finally(() => setIsAddingPlay(false));
  };

  const reorder = (playIds: readonly string[]) => {
    setPlays((current) => orderedBy(current, playIds));
    void saveOrder(playIds, "The new order could not be saved. Try again.");
  };

  // View reads the playbook when it opens, so the page goes there only once what is waiting is
  // sent: its banner about unpublished changes would otherwise miss an edit still on its way. A
  // request that ends after the coach left this playbook takes them nowhere.
  const openView = async (state?: { justPublished: true }) => {
    await saver.whenSettled();
    if (!isMountedRef.current) return;
    await navigate(`/playbooks/${playbook.id}`, { state });
  };

  // Publishing takes what is saved, so what is still waiting is sent first. A save that fails
  // stops it, since the published version would then lack what the screen shows. So does a save
  // that met another coach's version or a deleted play: this page's version is then in a copy, and
  // the notice that says so would be left behind on the way to View. Once published, the page goes
  // to View, which is the published version.
  const publish = async () => {
    const settled = await saver.whenSettled();
    if (settled === "failed") {
      setNotice("The last changes could not be saved, so nothing was published. Try again.");
      return;
    }
    if (settled === "displaced") return;
    const published = await publisher.publish();
    if (published === null) return;
    await openView({ justPublished: true });
  };

  const forgetDeleted = (playId: string) => {
    setDeletedPlays((current) => current.filter((other) => other.id !== playId));
  };

  // Deleting asks nothing: the play goes to the deleted plays, where it can be restored.
  const removePlay = (playId: string) => {
    const play = plays.find((p) => p.id === playId);
    if (play === undefined) return;
    const index = plays.indexOf(play);
    const remaining = plays.filter((p) => p.id !== playId);
    setPlays(remaining);
    if (loaded?.playId === playId) {
      setLoaded(toLoaded(remaining[index] ?? remaining[index - 1]));
    }
    const deleted = { id: play.id, title: play.title, deletedAt: Date.now() };
    setDeletedPlays((current) => [deleted, ...current]);
    saver
      .sendLast(playId)
      .then(() => deletePlay(playId))
      .catch((error: unknown) => {
        // Another coach deleted it first: it is among the deleted plays, which is what was asked for.
        if (error instanceof ApiError && error.status === 404) return;
        forgetDeleted(playId);
        setNotice(`"${play.title}" could not be deleted. Reload the page to see what is there.`);
      });
  };

  const restore = (deleted: DeletedPlay) => {
    restorePlay(deleted.id)
      .then(({ plays: serverPlays }) => {
        forgetDeleted(deleted.id);
        applyServerPlays(serverPlays);
        setLoaded(toLoaded(serverPlays.find((play) => play.id === deleted.id)));
      })
      .catch(() => setNotice(`"${deleted.title}" could not be restored. Try again.`));
  };

  const removeForever = (deleted: DeletedPlay) => {
    if (!window.confirm(`Delete "${deleted.title}" forever? This cannot be undone.`)) return;
    deletePlayForever(deleted.id)
      .then(() => forgetDeleted(deleted.id))
      .catch(() => setNotice(`"${deleted.title}" could not be deleted. Try again.`));
  };

  // Shown at once and taken back if the Worker does not take it. Hiding is not a save of the play
  // (its version stays), so it does not go through the saver.
  const setHidden = (playId: string, hidden: boolean) => {
    const withHidden = (value: boolean) => (list: readonly Play[]) =>
      list.map((play) => (play.id === playId ? { ...play, hidden: value } : play));
    setPlays(withHidden(hidden));
    setPlayHidden(playId, { hidden }).catch(() => {
      setPlays(withHidden(!hidden));
      setNotice(
        hidden
          ? "The play could not be hidden. Try again."
          : "The play could not be shown. Try again.",
      );
    });
  };

  return (
    <>
      <AppHeader
        breadcrumb={
          <>
            <PlaybookTitle
              title={title}
              canRename={isRoleAllowed(role, "rename-playbook")}
              startsRenaming={isNew}
              onRename={renameTo}
            />
            <PlaybookSwitcher currentId={playbook.id} />
          </>
        }
      >
        <SaveStatus status={saver.status} onRetry={saver.retry} />
        <span className="publish-status" role="status">
          {publisher.state.status === "error" ? (
            <span className="publish-status-error">{publisher.message}</span>
          ) : (
            publisher.message
          )}
          {hasChanges && !publisher.isBusy && (
            <span className="publish-badge">Unpublished changes</span>
          )}
        </span>
        <ModeSwitch
          playbookId={playbook.id}
          mode="edit"
          canView={snapshot != null}
          onOpenView={() => void openView()}
        />
        <button
          type="button"
          className="button button-small button-primary"
          // With everything published there is nothing for a publish to change.
          disabled={publisher.isBusy || (snapshot !== undefined && !hasChanges)}
          title={snapshot !== undefined && !hasChanges ? "Everything is published" : undefined}
          onClick={() => void publish()}
        >
          Publish
        </button>
      </AppHeader>
      <main className="editor">
        {notice !== null && (
          <div className="notice notice-warn editor-notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="button button-small button-quiet"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        )}
        <div className="editor-body">
          <PlayRail
            plays={plays}
            tags={tagging.tags}
            playTagIds={tagging.playTagIds}
            selectedPlayId={loaded?.playId ?? null}
            onSelect={selectPlay}
            isAdding={isAddingPlay}
            onAdd={addPlay}
            onReorder={reorder}
            deletedPlays={deletedPlays}
            onRestore={restore}
            onDeleteForever={removeForever}
          />
          {loaded !== null && selectedPlay !== null ? (
            <div className="play-column">
              <PlayHeader
                play={selectedPlay}
                tags={tagging.tags}
                tagIds={tagging.playTagIds[selectedPlay.id] ?? []}
                onChange={updatePlay}
                onTagsChange={tagging.setTagsOfPlay}
                tagActions={tagging.tagActions}
                onHiddenChange={setHidden}
                onDelete={removePlay}
              />
              <PlayDiagram loaded={loaded} onChange={handleDiagramChange} />
              <PlayNotes play={selectedPlay} onChange={updatePlay} />
            </div>
          ) : (
            <div className="editor-empty">
              <div className="empty">
                <p>This playbook has no plays yet.</p>
                <button
                  type="button"
                  className="button button-small button-primary button-with-icon"
                  aria-label="Add play"
                  disabled={isAddingPlay}
                  onClick={addPlay}
                >
                  <PlusIcon />
                  Add
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
