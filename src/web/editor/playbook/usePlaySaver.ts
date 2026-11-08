import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Play } from "../../../shared/api";
import { patchPlay } from "../api";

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

type PendingSave = {
  // The most recent local copy, the one the next request sends
  latest: Play;
  // Edited since the last request went out
  isDirty: boolean;
  isInFlight: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
};

type UsePlaySaverOptions = {
  /** The row the Worker wrote: the version to send with the next change. */
  readonly onSaved: (saved: Play) => void;
  /** Another editor saved first. `local` is this page's copy, `server` is theirs. */
  readonly onConflict: (local: Play, server: Play) => void;
};

export type PlaySaver = {
  readonly status: SaveStatus;
  /**
   * Records an edit and schedules the save. `current` is the play as the page holds it, used as the
   * base when no save of this play is pending; otherwise the changes stack on the copy already
   * waiting, so two edits in one tick both reach the server.
   */
  readonly scheduleSave: (current: Play, changes: PlayChanges) => void;
  /** Sends every play whose last save failed. */
  readonly retry: () => void;
  /** Drops what is waiting for a play that no longer exists. */
  readonly discard: (playId: string) => void;
};

// A title cleared in the field stays on the screen but is not sent: the Worker rejects a blank one,
// and the previous title is what the row keeps until a new one is typed.
function sendPlay(play: Play) {
  return patchPlay(play.id, {
    version: play.version,
    title: play.title.trim() === "" ? undefined : play.title,
    notes: play.notes,
    data: play.data,
  });
}

function deriveStatus(
  pending: ReadonlyMap<string, PendingSave>,
  lastOutcome: SaveStatus,
): SaveStatus {
  let isAnyPending = false;
  for (const save of pending.values()) {
    if (save.isInFlight) return "saving";
    if (save.isDirty) isAnyPending = true;
  }
  if (isAnyPending && lastOutcome !== "error") return "pending";
  return lastOutcome;
}

// The debounced PATCH behind the editor. The timers and the in-flight requests live in a ref: they are
// not rendered, and a request that ends after the page moved on must not touch React state.
export function usePlaySaver({ onSaved, onConflict }: UsePlaySaverOptions): PlaySaver {
  const pendingRef = useRef(new Map<string, PendingSave>());
  // The version each play reached through this page's saves. An edit made between a save's answer
  // and the render that shows it still carries the version before that save; the higher of the two
  // is the row's, so it is sent instead of turning that edit into a conflict.
  const writtenVersionsRef = useRef(new Map<string, number>());
  const lastOutcomeRef = useRef<SaveStatus>("idle");
  const isMountedRef = useRef(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  // The answers arrive from timers and requests, so the callbacks are read through effect events:
  // the workspace's handlers of the latest render, not of the render that scheduled the save.
  const notifySaved = useEffectEvent(onSaved);
  const notifyConflict = useEffectEvent(onConflict);

  const publishStatus = () => {
    if (!isMountedRef.current) return;
    setStatus(deriveStatus(pendingRef.current, lastOutcomeRef.current));
  };

  const flush = async (playId: string) => {
    const save = pendingRef.current.get(playId);
    if (save === undefined || save.isInFlight || !save.isDirty) return;
    const sending = save.latest;
    save.isInFlight = true;
    save.isDirty = false;
    publishStatus();

    try {
      const result = await sendPlay(sending);
      save.isInFlight = false;
      if (result.outcome === "saved") {
        // Edits made while the request was out go with the next one, on top of the version just written.
        save.latest = {
          ...save.latest,
          version: result.play.version,
          updatedAt: result.play.updatedAt,
        };
        writtenVersionsRef.current.set(playId, result.play.version);
        lastOutcomeRef.current = "saved";
        notifySaved(result.play);
        if (save.isDirty) void flush(playId);
        else pendingRef.current.delete(playId);
      } else {
        pendingRef.current.delete(playId);
        writtenVersionsRef.current.delete(playId);
        lastOutcomeRef.current = "conflict";
        notifyConflict(save.latest, result.play);
      }
    } catch {
      save.isInFlight = false;
      save.isDirty = true;
      lastOutcomeRef.current = "error";
    }
    publishStatus();
  };

  const scheduleSave = (current: Play, changes: PlayChanges) => {
    const existing = pendingRef.current.get(current.id);
    const writtenVersion = writtenVersionsRef.current.get(current.id) ?? 0;
    const save: PendingSave = existing ?? {
      latest: { ...current, version: Math.max(current.version, writtenVersion) },
      isDirty: false,
      isInFlight: false,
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

  const discard = (playId: string) => {
    const save = pendingRef.current.get(playId);
    if (save?.timer !== undefined) clearTimeout(save.timer);
    pendingRef.current.delete(playId);
    writtenVersionsRef.current.delete(playId);
    publishStatus();
  };

  useEffect(() => {
    isMountedRef.current = true;
    const pending = pendingRef.current;
    return () => {
      isMountedRef.current = false;
      // Leaving the page sends what is still waiting, whether its timer is running or its last
      // attempt failed, instead of dropping it. A play whose request is out stays in the map: that
      // request's answer sends the edits made since, on top of the version it wrote. The outcome has
      // nowhere to be shown any more, so a conflict or a failure here is left for the next visit.
      for (const [playId, save] of pending) {
        if (save.timer !== undefined) clearTimeout(save.timer);
        save.timer = undefined;
        if (save.isInFlight) continue;
        pending.delete(playId);
        if (save.isDirty) sendPlay(save.latest).catch(() => undefined);
      }
    };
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

  return { status, scheduleSave, retry, discard };
}
