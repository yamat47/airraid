import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Play } from "../../../shared/api";
import { type PatchPlayResult, patchPlay } from "../api";

// How long the page waits after the last edit before it sends the play ("Saving" in docs/design.md).
export const SAVE_DEBOUNCE_MS = 800;

export type SaveStatus =
  | "idle"
  // Edited, waiting for the pause before the request goes out
  | "pending"
  | "saving"
  | "saved"
  | "conflict"
  | "error";

export type PlayChanges = Partial<Pick<Play, "title" | "notes" | "data">>;

/** How the saves that whenSettled waited for ended. */
export type SettledSaves =
  // What is on the screen is on the Worker.
  | "saved"
  // A save failed, and what is on the Worker is not all that is on the screen.
  | "failed"
  // A save met another coach's version of its play, or found the play deleted. This page's version
  // is not in that play: the workspace keeps it as a copy and says so.
  | "displaced";

type PendingSave = {
  // The most recent local copy, the one the next request sends
  latest: Play;
  // Edited since the last request went out, or that request failed
  isDirty: boolean;
  isInFlight: boolean;
  // The last request failed and nothing was sent since
  hasFailed: boolean;
  // What the failed requests carried. A request can be written although its answer never arrived,
  // and the next one then meets that row as a conflict; these tell it apart from another editor's.
  unconfirmed: Play[];
  timer: ReturnType<typeof setTimeout> | undefined;
};

type UsePlaySaverOptions = {
  /** The row the Worker wrote: the version to send with the next change. */
  readonly onSaved: (saved: Play) => void;
  /** Another editor saved first. `local` is this page's copy, `server` is theirs. */
  readonly onConflict: (local: Play, server: Play) => void;
  /** The play is no longer on the Worker: another editor deleted it. `local` is this page's copy. */
  readonly onGone: (local: Play) => void;
};

export type PlaySaver = {
  readonly status: SaveStatus;
  /**
   * Records an edit and schedules the save. `current` is the play as the page holds it, used as the
   * base when no save of this play is pending; otherwise the changes stack on the copy already
   * waiting, so two edits in one tick both reach the server.
   */
  readonly scheduleSave: (current: Play, changes: PlayChanges) => void;
  /** Sends every play that is waiting, the ones whose last save failed included. */
  readonly retry: () => void;
  /**
   * For a play this page is deleting: sends what is waiting for it one last time, so the deleted
   * play holds the last edit if it is restored, and forgets the play. The answer is not looked at,
   * and one still on its way is ignored.
   */
  readonly sendLast: (playId: string) => Promise<void>;
  /**
   * Sends every play that is waiting now and answers once nothing is waiting or out any more, with
   * how the saves ended. For what has to work on the saved plays, such as a publish.
   */
  readonly whenSettled: () => Promise<SettledSaves>;
};

// A title cleared in the field stays on the screen but is not sent: the Worker rejects a blank one,
// and the previous title is what the row keeps until a new one is typed.
function sentTitle(play: Play): string | undefined {
  const title = play.title.trim();
  return title === "" ? undefined : title;
}

function sendPlay(play: Play, isLeaving: boolean) {
  return patchPlay(
    play.id,
    { version: play.version, title: sentTitle(play), notes: play.notes, data: play.data },
    { keepalive: isLeaving },
  );
}

// Whether the row is what one of this page's requests wrote: the content it sent, one version on.
function isWriteOf(sent: Play, row: Play): boolean {
  const title = sentTitle(sent);
  return (
    row.version === sent.version + 1 &&
    row.notes === sent.notes &&
    (title === undefined || row.title === title) &&
    JSON.stringify(row.data) === JSON.stringify(sent.data)
  );
}

type SettledOutcome = "idle" | "saved" | "conflict";

// A failure is kept per play, not as the outcome of the latest request: a later save of another
// play that goes through must not hide the one that did not.
function deriveStatus(
  pending: ReadonlyMap<string, PendingSave>,
  lastOutcome: SettledOutcome,
): SaveStatus {
  let hasFailed = false;
  let isAnyDirty = false;
  for (const save of pending.values()) {
    if (save.isInFlight) return "saving";
    if (save.hasFailed) hasFailed = true;
    if (save.isDirty) isAnyDirty = true;
  }
  if (hasFailed) return "error";
  if (isAnyDirty) return "pending";
  return lastOutcome;
}

// The debounced PATCH behind the editor. The timers and the in-flight requests live in a ref: they are
// not rendered, and a request that ends after the page moved on must not touch React state.
export function usePlaySaver({ onSaved, onConflict, onGone }: UsePlaySaverOptions): PlaySaver {
  const pendingRef = useRef(new Map<string, PendingSave>());
  // The version each play reached through this page's saves. An edit made between a save's answer
  // and the render that shows it still carries the version before that save; the higher of the two
  // is the row's, so it is sent instead of turning that edit into a conflict.
  const writtenVersionsRef = useRef(new Map<string, number>());
  const lastOutcomeRef = useRef<SettledOutcome>("idle");
  const isMountedRef = useRef(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  // How many saves met another coach's row or a deleted play. The status cannot tell a waiter:
  // "conflict" stays until the next save, and a deleted play changes no status.
  const displacedCountRef = useRef(0);
  // Those waiting in whenSettled, answered by the next status that is neither pending nor saving.
  const settledWaitersRef = useRef<
    { readonly displacedBefore: number; readonly resolve: (settled: SettledSaves) => void }[]
  >([]);
  // The answers arrive from timers and requests, so the callbacks are read through effect events:
  // the workspace's handlers of the latest render, not of the render that scheduled the save.
  const notifySaved = useEffectEvent(onSaved);
  const notifyConflict = useEffectEvent(onConflict);
  const notifyGone = useEffectEvent(onGone);

  const publishStatus = () => {
    const next = deriveStatus(pendingRef.current, lastOutcomeRef.current);
    if (next !== "pending" && next !== "saving") {
      for (const waiter of settledWaitersRef.current.splice(0)) {
        const wasDisplaced = displacedCountRef.current !== waiter.displacedBefore;
        waiter.resolve(next === "error" ? "failed" : wasDisplaced ? "displaced" : "saved");
      }
    }
    if (!isMountedRef.current) return;
    setStatus(next);
  };

  // The row is at `row.version` with this page's content, as far as `isUpToDate` says: edits made
  // while the request was out, or the content a lost answer left behind, go with the next request.
  const settleSaved = (playId: string, save: PendingSave, row: Play, isUpToDate: boolean) => {
    save.latest = { ...save.latest, version: row.version, updatedAt: row.updatedAt };
    save.unconfirmed = [];
    if (!isUpToDate) save.isDirty = true;
    writtenVersionsRef.current.set(playId, row.version);
    lastOutcomeRef.current = "saved";
    notifySaved(row);
    if (save.isDirty) void flush(playId);
    else pendingRef.current.delete(playId);
    // A request went through, so the Worker is reachable again: the saves that failed go too.
    for (const [otherId, other] of pendingRef.current) {
      if (other.hasFailed) void flush(otherId);
    }
  };

  const flush = async (playId: string, { isLeaving = false } = {}) => {
    const save = pendingRef.current.get(playId);
    if (save === undefined || save.isInFlight || !save.isDirty) return;
    const sent = save.latest;
    save.isInFlight = true;
    save.isDirty = false;
    save.hasFailed = false;
    publishStatus();

    let result: PatchPlayResult | undefined;
    try {
      result = await sendPlay(sent, isLeaving);
    } catch {
      result = undefined;
    }
    save.isInFlight = false;
    // The play was deleted on this page while the request was out, so its answer has nothing to
    // update, and a conflict must not bring the play back as a copy.
    if (pendingRef.current.get(playId) !== save) return;

    if (result === undefined) {
      save.isDirty = true;
      save.hasFailed = true;
      save.unconfirmed.push(sent);
    } else {
      settle(playId, save, sent, result);
    }
    publishStatus();
  };

  const settle = (playId: string, save: PendingSave, sent: Play, result: PatchPlayResult) => {
    switch (result.outcome) {
      case "saved":
        settleSaved(playId, save, result.play, true);
        return;
      case "conflict": {
        const row = result.play;
        const ownWrite = [sent, ...save.unconfirmed].find((candidate) => isWriteOf(candidate, row));
        if (ownWrite !== undefined) {
          settleSaved(playId, save, row, ownWrite === sent);
          return;
        }
        pendingRef.current.delete(playId);
        writtenVersionsRef.current.delete(playId);
        lastOutcomeRef.current = "conflict";
        displacedCountRef.current += 1;
        notifyConflict(save.latest, row);
        return;
      }
      case "gone":
        pendingRef.current.delete(playId);
        writtenVersionsRef.current.delete(playId);
        displacedCountRef.current += 1;
        notifyGone(save.latest);
        return;
      default: {
        const exhaustive: never = result;
        return exhaustive;
      }
    }
  };

  const scheduleSave = (current: Play, changes: PlayChanges) => {
    const existing = pendingRef.current.get(current.id);
    const writtenVersion = writtenVersionsRef.current.get(current.id) ?? 0;
    const save: PendingSave = existing ?? {
      latest: { ...current, version: Math.max(current.version, writtenVersion) },
      isDirty: false,
      isInFlight: false,
      hasFailed: false,
      unconfirmed: [],
      timer: undefined,
    };
    save.latest = { ...save.latest, ...changes };
    save.isDirty = true;
    if (save.timer !== undefined) clearTimeout(save.timer);
    save.timer = setTimeout(() => {
      save.timer = undefined;
      void flush(current.id);
    }, SAVE_DEBOUNCE_MS);
    pendingRef.current.set(current.id, save);
    publishStatus();
  };

  const retry = () => {
    for (const playId of pendingRef.current.keys()) void flush(playId);
  };

  // Sends every play that is waiting now, whether its timer is running or its last attempt failed.
  const flushWaiting = (isLeaving = false) => {
    for (const [playId, save] of pendingRef.current) {
      if (save.timer !== undefined) clearTimeout(save.timer);
      save.timer = undefined;
      void flush(playId, { isLeaving });
    }
  };

  const whenSettled = () =>
    new Promise<SettledSaves>((resolve) => {
      settledWaitersRef.current.push({ displacedBefore: displacedCountRef.current, resolve });
      flushWaiting();
      // With nothing waiting no flush ran, and so nothing would answer.
      publishStatus();
    });

  const sendLast = async (playId: string) => {
    const save = pendingRef.current.get(playId);
    if (save?.timer !== undefined) clearTimeout(save.timer);
    pendingRef.current.delete(playId);
    writtenVersionsRef.current.delete(playId);
    publishStatus();
    // With a request out, the edits made since go unsent: they would meet the version that
    // request is about to write, and the play is on its way out.
    if (save === undefined || !save.isDirty || save.isInFlight) return;
    await sendPlay(save.latest, false).catch(() => {});
  };

  // Leaving the page sends what is still waiting. It goes through the same path as any save, so a
  // conflict found on the way out still keeps the local copy; only the status has nowhere to be
  // shown. A play whose request is out stays in the map: that request's answer sends the edits
  // made since.
  const sendWaiting = useEffectEvent(flushWaiting);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sendWaiting(false);
    };
  }, []);

  // Closing or reloading the tab unmounts nothing, so the same is done on pagehide, with requests
  // the browser finishes after the page is gone (keepalive). The prompt stays as well: a request
  // that is out or one the browser refuses to keep alive (a body over 64 KiB) can still be lost.
  useEffect(() => {
    const onPageHide = () => sendWaiting(true);
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  const hasUnsavedChanges = status === "pending" || status === "saving" || status === "error";
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedChanges]);

  return { status, scheduleSave, retry, sendLast, whenSettled };
}
