import { migratePlayData, type PlayData } from "@yamat47/playmaker";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  PLAY_TITLE_MAX_LENGTH,
  type Play,
  type Playbook,
  type SnapshotSummary,
} from "../../../shared/api";
import { isRoleAllowed, type Role } from "../../../shared/roles";
import {
  ApiError,
  createPlay,
  deletePlay,
  getPlaybook,
  getSnapshot,
  renamePlaybook,
  reorderPlays,
} from "../api";
import { PlaybookTitle } from "./PlaybookTitle";
import { PlayDetails } from "./PlayDetails";
import { type LoadedPlay, PlayDiagram } from "./PlayDiagram";
import { PlayRail } from "./PlayRail";
import { PublishControls } from "./PublishControls";
import { SaveStatus } from "./SaveStatus";
import { ShareDialog } from "./ShareDialog";
import { type PlayChanges, usePlaySaver } from "./usePlaySaver";

type PlaybookWorkspaceProps = {
  readonly playbook: Playbook;
  readonly role: Role;
  /** The plays as loaded; from here on the page owns them. */
  readonly initialPlays: readonly Play[];
};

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

// The editor page: the rail, one diagram, the details panel, and the saver that ties them to the API.
export function PlaybookWorkspace({ playbook, role, initialPlays }: PlaybookWorkspaceProps) {
  const [title, setTitle] = useState(playbook.title);
  const [plays, setPlays] = useState<readonly Play[]>(initialPlays);
  const [loaded, setLoaded] = useState<LoadedPlay | null>(() => toLoaded(initialPlays[0]));
  const [notice, setNotice] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  // Undefined until the Worker answered, and left so when it did not: the badge then stays off
  // rather than claiming either way, and publishing still works.
  const [snapshot, setSnapshot] = useState<SnapshotSummary | null | undefined>(undefined);
  const canShare = isRoleAllowed(role, "manage-members");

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

  // The list on the screen is the one loaded with the page. When the Worker says the order does
  // not match (another editor added or deleted a play), the list is read again; plays with edits
  // still on their way keep what the page holds. The diagram reloads when the play it shows was
  // replaced, so it does not keep drawing a diagram the panel no longer describes.
  const refreshPlays = async () => {
    const { plays: serverPlays } = await getPlaybook(playbook.id);
    setPlays((current) =>
      serverPlays.map((serverPlay) => {
        const localPlay = current.find((play) => play.id === serverPlay.id);
        return localPlay !== undefined && localPlay.version === serverPlay.version
          ? localPlay
          : serverPlay;
      }),
    );
    setLoaded((current) => {
      const shown = serverPlays.find((play) => play.id === current?.playId);
      if (shown === undefined) return toLoaded(serverPlays[0]);
      const localShown = plays.find((play) => play.id === shown.id);
      return localShown?.version === shown.version ? current : toLoaded(shown);
    });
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
    try {
      const playIds = insertAfter(plays, copy, server.id).map((play) => play.id);
      await reorderPlays(playbook.id, { playIds });
    } catch (error) {
      if (error instanceof ApiError && error.code === "play_ids_mismatch") {
        await refreshPlays();
      } else {
        setNotice(
          `Another coach saved "${server.title}" first. Your version is kept as "${copyTitle}" at the end of the list; its place could not be saved.`,
        );
      }
    }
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
    createPlay(playbook.id, {
      title: `Play ${plays.length + 1}`,
      notes: "",
      data: migratePlayData({}),
    })
      .then(({ play }) => {
        setPlays((current) => [...current, play]);
        setLoaded(toLoaded(play));
      })
      .catch(() => setNotice("The play could not be added. Try again."));
  };

  const movePlay = (playId: string, direction: -1 | 1) => {
    const index = plays.findIndex((play) => play.id === playId);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= plays.length) return;
    const ordered = [...plays];
    const [moved] = ordered.splice(index, 1);
    if (moved === undefined) return;
    ordered.splice(target, 0, moved);
    setPlays(ordered);
    reorderPlays(playbook.id, { playIds: ordered.map((play) => play.id) }).catch(
      (error: unknown) => {
        if (error instanceof ApiError && error.code === "play_ids_mismatch") {
          void refreshPlays();
        } else {
          setNotice("The new order could not be saved. Try again.");
        }
      },
    );
  };

  const removePlay = (playId: string) => {
    const play = plays.find((p) => p.id === playId);
    if (play === undefined) return;
    if (!window.confirm(`Delete "${play.title}"? This cannot be undone.`)) return;
    saver.discard(playId);
    const index = plays.indexOf(play);
    const remaining = plays.filter((p) => p.id !== playId);
    setPlays(remaining);
    if (loaded?.playId === playId) {
      setLoaded(toLoaded(remaining[index] ?? remaining[index - 1]));
    }
    deletePlay(playId).catch(() => {
      setNotice(`"${play.title}" could not be deleted. Reload the page to see what is there.`);
    });
  };

  return (
    <main className="editor">
      <div className="editor-toolbar">
        <Link to="/playbooks" className="editor-back">
          Playbooks
        </Link>
        <PlaybookTitle
          title={title}
          canRename={isRoleAllowed(role, "rename-playbook")}
          onRename={renameTo}
        />
        <SaveStatus status={saver.status} onRetry={saver.retry} />
        <PublishControls
          playbookId={playbook.id}
          plays={plays}
          snapshot={snapshot}
          canReadViewLink={isRoleAllowed(role, "manage-view-link")}
          onPublished={setSnapshot}
        />
        {canShare && (
          <button
            type="button"
            className="button button-small"
            onClick={() => setIsShareOpen(true)}
          >
            Share
          </button>
        )}
      </div>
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
          selectedPlayId={loaded?.playId ?? null}
          onSelect={selectPlay}
          onAdd={addPlay}
          onRename={(playId, title) => updatePlay(playId, { title })}
          onMove={movePlay}
          onDelete={removePlay}
        />
        {loaded !== null && selectedPlay !== null ? (
          <>
            <PlayDiagram loaded={loaded} onChange={handleDiagramChange} />
            <PlayDetails play={selectedPlay} onChange={updatePlay} />
          </>
        ) : (
          <div className="editor-empty">
            <p className="empty">Add a play to start drawing.</p>
          </div>
        )}
      </div>
      {canShare && (
        <ShareDialog
          playbook={{ ...playbook, title }}
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
        />
      )}
    </main>
  );
}
