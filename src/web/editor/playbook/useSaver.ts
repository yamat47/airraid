import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Play, PlayTemplate, StoredPlayData } from "../../../shared/api";
import { type PatchResult, patchPlay, patchTemplate } from "../api";

// How long the page waits after the last edit before it sends the play ("Saving" in docs/design.md).
export const SAVE_DEBOUNCE_MS = 800;

/** What the saver saves: a play, or a template, which is drawn in the same editor. */
export type SavedKind = "play" | "template";

// What the saver keeps of either: what a save sends, and the version it is sent with. A play has
// notes and a template has none; nothing else differs between the two requests, so one saver, and
// one "Saved" on the screen, serves both.
export type LocalCopy = {
  readonly id: string;
  readonly title: string;
  readonly data: StoredPlayData;
  readonly version: number;
  readonly notes?: string;
};

/** A row as the Worker answered it, under the kind of the save that asked. */
export type SavedRow =
  | { readonly kind: "play"; readonly row: Play }
  | { readonly kind: "template"; readonly row: PlayTemplate };

export type SaveStatus =
  | "idle"
  // Edited, waiting for the pause before the request goes out
  | "pending"
  | "saving"
  | "saved"
  | "conflict"
  | "error";

export type PlayChanges = Partial<Pick<Play, "title" | "notes" | "data">>;
export type TemplateChanges = Partial<Pick<PlayTemplate, "title" | "data">>;

/** How the saves that whenSettled waited for ended. */
export type SettledSaves =
  // What is on the screen is on the Worker.
  | "saved"
  // A save failed, and what is on the Worker is not all that is on the screen.
  | "failed"
  // A save met another editor's version of its play or template, or found it deleted. This page's
  // version is not in that row: the workspace keeps it as a copy and says so.
  | "displaced";

type PendingSave = {
  kind: SavedKind;
  // The most recent local copy, the one the next request sends
  latest: LocalCopy;
  // Edited since the last request went out, or that request failed
  isDirty: boolean;
  isInFlight: boolean;
  // The last request failed and nothing was sent since
  hasFailed: boolean;
  // What the failed requests carried. A request can be written although its answer never arrived,
  // and the next one then meets that row as a conflict; these tell it apart from another editor's.
  unconfirmed: LocalCopy[];
  timer: ReturnType<typeof setTimeout> | undefined;
};

type UseSaverOptions = {
  /** The row the Worker wrote: the version to send with the next change. */
  readonly onSaved: (saved: SavedRow) => void;
  /** Another editor saved first. `local` is this page's copy, `server` is theirs. */
  readonly onConflict: (local: LocalCopy, server: SavedRow) => void;
  /** The row is no longer on the Worker: another editor deleted it. `local` is this page's copy. */
  readonly onGone: (kind: SavedKind, local: LocalCopy) => void;
};

export type Saver = {
  readonly status: SaveStatus;
  /** Whether an edit is not on the Worker yet: waiting for its pause, on its way, or failed. */
  readonly hasUnsavedChanges: boolean;
  /**
   * Records an edit and schedules the save. `current` is the row as the page holds it, used as the
   * base when no save of it is pending; otherwise the changes stack on the copy already waiting,
   * so two edits in one tick both reach the server.
   */
  readonly scheduleSave: {
    (kind: "play", current: Play, changes: PlayChanges): void;
    (kind: "template", current: PlayTemplate, changes: TemplateChanges): void;
  };
  /** Sends everything that is waiting, what failed to save the last time included. */
  readonly retry: () => void;
  /**
   * For a play this page is deleting: sends what is waiting for it one last time, so the deleted
   * play holds the last edit if it is restored, and forgets the play. The answer is not looked at,
   * and one still on its way is ignored.
   */
  readonly sendLast: (playId: string) => Promise<void>;
  /**
   * For a template this page is deleting, which is for good: what is waiting for it is dropped
   * unsent, and an answer still on its way is ignored.
   */
  readonly discard: (templateId: string) => void;
  /**
   * Sends everything that is waiting now and answers once nothing is waiting or out any more, with
   * how the saves ended. For what has to work on the saved plays, such as a publish.
   */
  readonly whenSettled: () => Promise<SettledSaves>;
};

// A title cleared in the field stays on the screen but is not sent: the Worker rejects a blank one,
// and the previous title is what the row keeps until a new one is typed.
function sentTitle(copy: LocalCopy): string | undefined {
  const title = copy.title.trim();
  return title === "" ? undefined : title;
}

type SendResult = PatchResult<SavedRow>;

function underKind<Kind extends SavedKind, Row>(
  kind: Kind,
  result: PatchResult<Row>,
): PatchResult<{ readonly kind: Kind; readonly row: Row }> {
  if (result.outcome === "gone") return result;
  return { outcome: result.outcome, row: { kind, row: result.row } };
}

async function sendCopy(kind: SavedKind, copy: LocalCopy, isLeaving: boolean): Promise<SendResult> {
  const { id, version, notes, data } = copy;
  const title = sentTitle(copy);
  const options = { keepalive: isLeaving };
  if (kind === "play") {
    return underKind(kind, await patchPlay(id, { version, title, notes, data }, options));
  }
  return underKind(kind, await patchTemplate(id, { version, title, data }, options));
}

// Whether the row is what one of this page's requests wrote: the content it sent, one version on.
function isWriteOf(sent: LocalCopy, row: LocalCopy): boolean {
  const title = sentTitle(sent);
  return (
    row.version === sent.version + 1 &&
    row.notes === sent.notes &&
    (title === undefined || row.title === title) &&
    JSON.stringify(row.data) === JSON.stringify(sent.data)
  );
}

type SettledOutcome = "idle" | "saved" | "conflict";

// A failure is kept per row, not as the outcome of the latest request: a later save of another
// play or template that goes through must not hide the one that did not.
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
export function useSaver({ onSaved, onConflict, onGone }: UseSaverOptions): Saver {
  const pendingRef = useRef(new Map<string, PendingSave>());
  // The version each row reached through this page's saves. An edit made between a save's answer
  // and the render that shows it still carries the version before that save; the higher of the two
  // is the row's, so it is sent instead of turning that edit into a conflict.
  const writtenVersionsRef = useRef(new Map<string, number>());
  const lastOutcomeRef = useRef<SettledOutcome>("idle");
  const isMountedRef = useRef(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  // How many saves met another editor's row or a deleted one. The status cannot tell a waiter:
  // "conflict" stays until the next save, and a deleted row changes no status.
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
  const settleSaved = (id: string, save: PendingSave, server: SavedRow, isUpToDate: boolean) => {
    save.latest = { ...save.latest, version: server.row.version };
    save.unconfirmed = [];
    if (!isUpToDate) save.isDirty = true;
    writtenVersionsRef.current.set(id, server.row.version);
    lastOutcomeRef.current = "saved";
    notifySaved(server);
    if (save.isDirty) void flush(id);
    else pendingRef.current.delete(id);
    // A request went through, so the Worker is reachable again: the saves that failed go too.
    for (const [otherId, other] of pendingRef.current) {
      if (other.hasFailed) void flush(otherId);
    }
  };

  const flush = async (id: string, { isLeaving = false } = {}) => {
    const save = pendingRef.current.get(id);
    if (save === undefined || save.isInFlight || !save.isDirty) return;
    const sent = save.latest;
    save.isInFlight = true;
    save.isDirty = false;
    save.hasFailed = false;
    publishStatus();

    let result: SendResult | undefined;
    try {
      result = await sendCopy(save.kind, sent, isLeaving);
    } catch {
      result = undefined;
    }
    save.isInFlight = false;
    // The row was deleted on this page while the request was out, so its answer has nothing to
    // update, and a conflict must not bring it back as a copy.
    if (pendingRef.current.get(id) !== save) return;

    if (result === undefined) {
      save.isDirty = true;
      save.hasFailed = true;
      save.unconfirmed.push(sent);
    } else {
      settle(id, save, sent, result);
    }
    publishStatus();
  };

  const settle = (id: string, save: PendingSave, sent: LocalCopy, result: SendResult) => {
    switch (result.outcome) {
      case "saved":
        settleSaved(id, save, result.row, true);
        return;
      case "conflict": {
        const server = result.row;
        const ownWrite = [sent, ...save.unconfirmed].find((candidate) =>
          isWriteOf(candidate, server.row),
        );
        if (ownWrite !== undefined) {
          settleSaved(id, save, server, ownWrite === sent);
          return;
        }
        pendingRef.current.delete(id);
        writtenVersionsRef.current.delete(id);
        lastOutcomeRef.current = "conflict";
        displacedCountRef.current += 1;
        notifyConflict(save.latest, server);
        return;
      }
      case "gone":
        pendingRef.current.delete(id);
        writtenVersionsRef.current.delete(id);
        displacedCountRef.current += 1;
        notifyGone(save.kind, save.latest);
        return;
      default: {
        const exhaustive: never = result;
        return exhaustive;
      }
    }
  };

  const scheduleSave = (kind: SavedKind, current: LocalCopy, changes: PlayChanges) => {
    const existing = pendingRef.current.get(current.id);
    const writtenVersion = writtenVersionsRef.current.get(current.id) ?? 0;
    const save: PendingSave = existing ?? {
      kind,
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
    for (const id of pendingRef.current.keys()) void flush(id);
  };

  // Sends everything that is waiting now, whether its timer is running or its last attempt failed.
  const flushWaiting = (isLeaving = false) => {
    for (const [id, save] of pendingRef.current) {
      if (save.timer !== undefined) clearTimeout(save.timer);
      save.timer = undefined;
      void flush(id, { isLeaving });
    }
  };

  const whenSettled = () =>
    new Promise<SettledSaves>((resolve) => {
      settledWaitersRef.current.push({ displacedBefore: displacedCountRef.current, resolve });
      flushWaiting();
      // With nothing waiting no flush ran, and so nothing would answer.
      publishStatus();
    });

  const forget = (id: string): PendingSave | undefined => {
    const save = pendingRef.current.get(id);
    if (save?.timer !== undefined) clearTimeout(save.timer);
    pendingRef.current.delete(id);
    writtenVersionsRef.current.delete(id);
    publishStatus();
    return save;
  };

  const sendLast = async (playId: string) => {
    const save = forget(playId);
    // With a request out, the edits made since go unsent: they would meet the version that
    // request is about to write, and the play is on its way out.
    if (save === undefined || !save.isDirty || save.isInFlight) return;
    await sendCopy(save.kind, save.latest, false).catch(() => {});
  };

  const discard = (templateId: string) => {
    forget(templateId);
  };

  // Leaving the page sends what is still waiting. It goes through the same path as any save, so a
  // conflict found on the way out still keeps the local copy; only the status has nowhere to be
  // shown. A row whose request is out stays in the map: that request's answer sends the edits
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

  return { status, hasUnsavedChanges, scheduleSave, retry, sendLast, discard, whenSettled };
}
