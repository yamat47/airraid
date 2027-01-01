import { captureException } from "@sentry/browser";
import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useState } from "react";
import type { PublishedSnapshot, SnapshotItem } from "../../../shared/api";
import { drawPlayCard } from "../../published/playCard";
import { recordUsage } from "../../usage/usage";
import {
  ApiError,
  createSnapshot,
  getPublishPlan,
  uploadPlayCard,
  uploadSnapshotImage,
} from "../api";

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
  /** What to tell the user while a publish runs or after it failed; null otherwise. */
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

type Progress =
  | { readonly status: "planning" }
  | { readonly status: "rendering"; readonly done: number; readonly total: number }
  | { readonly status: "saving" };

// One attempt: the plan, the image of every play that needs one, then the snapshot.
async function publishOnce(
  playbookId: string,
  onProgress: (progress: Progress) => void,
): Promise<PublishedSnapshot> {
  onProgress({ status: "planning" });
  const { plays: plan } = await getPublishPlan(playbookId);
  const total = plan.filter((entry) => entry.needsImage).length;
  const items: SnapshotItem[] = [];
  let done = 0;
  for (const { play, needsImage, imageKey: plannedKey, tags, hasPlayLink } of plan) {
    let imageKey = plannedKey;
    if (needsImage) {
      onProgress({ status: "rendering", done, total });
      const png = await renderPlayToPng(migratePlayData(play.data), {
        width: IMAGE_WIDTH,
        // The app sets no --playmaker-* variables, so the defaults on the document root are
        // the colors the editor draws with.
        themeFrom: document.documentElement,
      }).catch((error: unknown) => {
        // The user is told and can go on, but a play that cannot be drawn is a bug, and the
        // Worker never hears of it.
        captureException(error);
        throw error;
      });
      imageKey = (await uploadSnapshotImage(playbookId, play.id, play.version, png)).imageKey;
      // A play with a link gets the card of its new version too, so that the preview of the link
      // follows the publish. Without the card the link shows the diagram as it is, and the
      // owner's dialog sends the card when it is next opened: the publish does not fail for it.
      if (hasPlayLink) {
        await drawPlayCard(png, play.title)
          .then((card) => uploadPlayCard(playbookId, play.id, play.version, card))
          .catch((error: unknown) => captureException(error));
      }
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
  onProgress({ status: "saving" });
  const { snapshot } = await createSnapshot(playbookId, { items });
  if (snapshot === null) throw new Error("the snapshot was not created");
  return snapshot;
}

/**
 * Publishes what is saved of the playbook and answers the new snapshot ("Publishing" in
 * docs/design.md). The plan comes from the Worker and the images are rendered from the rows it
 * returns, so what is published is what is saved. It throws when the publish failed.
 */
export async function publishPlaybook(
  playbookId: string,
  onProgress: (progress: Progress) => void = () => {},
): Promise<PublishedSnapshot> {
  try {
    return await publishOnce(playbookId, onProgress);
  } catch (error: unknown) {
    // The plan went stale while the images rendered. An upload answers 409 when a save moved
    // the play's version, most often this user's own autosave; the snapshot answers 409 when
    // a play of the plan was hidden or deleted meanwhile. One fresh plan picks the change up;
    // a second 409 is reported like any other failure.
    const isStalePlan =
      error instanceof ApiError &&
      (error.code === "version_conflict" || error.code === "play_unavailable");
    if (!isStalePlan) throw error;
    return publishOnce(playbookId, onProgress);
  }
}

// Publishing as a screen offers it: what to tell the user while it runs and after it failed.
// Edit and View both offer it, so it lives here and not in either screen.
export function usePublish(playbookId: string): Publisher {
  const [state, setState] = useState<PublishState>({ status: "idle" });

  const publish = async (): Promise<PublishedSnapshot | null> => {
    try {
      const snapshot = await publishPlaybook(playbookId, setState);
      // Here and not in publishPlaybook, which the sample also calls for itself as it starts.
      recordUsage({ name: "playbook_published", plays: snapshot.items.length });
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
