import { captureException } from "@sentry/browser";
import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useState } from "react";
import type { PublishedSnapshot, SnapshotItem } from "../../../shared/api";
import { ApiError, createSnapshot, getPublishPlan, uploadSnapshotImage } from "../api";

// The width of the published images ("Publishing" in docs/design.md): large enough for a phone
// held sideways and for print, and what the library renders by default.
const IMAGE_WIDTH = 1600;

export type PublishState =
  | { readonly status: "idle" }
  | { readonly status: "planning" }
  | { readonly status: "rendering"; readonly done: number; readonly total: number }
  | { readonly status: "saving" }
  | { readonly status: "error"; readonly message: string };

type Publisher = {
  readonly state: PublishState;
  readonly isBusy: boolean;
  /** What to tell the coach while a publish runs or after it failed; null otherwise. */
  readonly message: string | null;
  /** Publishes what is saved and answers the new snapshot, or null when the publish failed. */
  readonly publish: () => Promise<PublishedSnapshot | null>;
};

function describeError(error: unknown): string {
  return error instanceof ApiError
    ? `Couldn't publish (${error.code}). Try again.`
    : "Couldn't publish. Try again.";
}

function describe(state: PublishState): string | null {
  switch (state.status) {
    case "idle":
      return null;
    case "planning":
      return "Publishing…";
    case "rendering":
      return `Preparing play ${state.done + 1} of ${state.total}…`;
    case "saving":
      return "Saving the published version…";
    case "error":
      return state.message;
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

// Publishing as the browser runs it ("Publishing" in docs/design.md). The plan comes from the
// Worker and the images are rendered from the rows it returns, so what is published is what is
// saved. Edit and View both offer it, so the steps live here and not in either screen.
export function usePublish(playbookId: string): Publisher {
  const [state, setState] = useState<PublishState>({ status: "idle" });

  // One attempt: the plan, then the image of every play that needs one.
  const collectItems = async (): Promise<SnapshotItem[]> => {
    setState({ status: "planning" });
    const { plays: plan } = await getPublishPlan(playbookId);
    const total = plan.filter((entry) => entry.needsImage).length;
    const items: SnapshotItem[] = [];
    let done = 0;
    for (const { play, needsImage, imageKey: plannedKey, tags } of plan) {
      let imageKey = plannedKey;
      if (needsImage) {
        setState({ status: "rendering", done, total });
        const png = await renderPlayToPng(migratePlayData(play.data), {
          width: IMAGE_WIDTH,
          // The app sets no --playmaker-* variables, so the defaults on the document root are
          // the colors the editor draws with.
          themeFrom: document.documentElement,
        }).catch((error: unknown) => {
          // The coach is told and can go on, but a play that cannot be drawn is a bug, and the
          // Worker never hears of it.
          captureException(error);
          throw error;
        });
        imageKey = (await uploadSnapshotImage(playbookId, play.id, play.version, png)).imageKey;
        done += 1;
      }
      items.push({
        playId: play.id,
        title: play.title,
        notes: play.notes,
        version: play.version,
        imageKey,
        tags: [...tags],
      });
    }
    return items;
  };

  const publishOnce = async (): Promise<PublishedSnapshot> => {
    const items = await collectItems();
    setState({ status: "saving" });
    const { snapshot } = await createSnapshot(playbookId, { items });
    if (snapshot === null) throw new Error("the snapshot was not created");
    return snapshot;
  };

  const publish = async (): Promise<PublishedSnapshot | null> => {
    try {
      let snapshot: PublishedSnapshot;
      try {
        snapshot = await publishOnce();
      } catch (error: unknown) {
        // The plan went stale while the images rendered. An upload answers 409 when a save moved
        // the play's version, most often this coach's own autosave; the snapshot answers 409 when
        // a play of the plan was hidden or deleted meanwhile. One fresh plan picks the change up;
        // a second 409 is reported like any other failure.
        const isStalePlan =
          error instanceof ApiError &&
          (error.code === "version_conflict" || error.code === "play_unavailable");
        if (!isStalePlan) throw error;
        snapshot = await publishOnce();
      }
      setState({ status: "idle" });
      return snapshot;
    } catch (error: unknown) {
      setState({ status: "error", message: describeError(error) });
      return null;
    }
  };

  return {
    state,
    isBusy:
      state.status === "planning" || state.status === "rendering" || state.status === "saving",
    message: describe(state),
    publish,
  };
}
