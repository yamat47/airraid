import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useState } from "react";
import type { PublishedTag, SnapshotItem, SnapshotSummary } from "../../../shared/api";
import { hasUnpublishedChanges } from "../../../shared/publishing";
import { ApiError, createSnapshot, getPublishPlan, getViewLink, uploadSnapshotImage } from "../api";

// The width of the published images ("Publishing" in docs/design.md): large enough for a phone
// held sideways and for print, and what the library renders by default.
const IMAGE_WIDTH = 1600;

type PublishControlsProps = {
  readonly playbookId: string;
  /**
   * What a publish would take, as the page holds it: the plays that are not hidden, in order, each
   * with its version and its tags, which are compared with the snapshot.
   */
  readonly plays: readonly {
    readonly id: string;
    readonly version: number;
    readonly tags: readonly PublishedTag[];
  }[];
  /** The current snapshot, null before the first publish, undefined while it is not known. */
  readonly snapshot: SnapshotSummary | null | undefined;
  /** Whether the caller may read the view link, to offer the view page after publishing. */
  readonly canReadViewLink: boolean;
  /** Awaited before "Published" is shown, so the page can bring its plays in line first. */
  readonly onPublished: (snapshot: SnapshotSummary) => Promise<void>;
};

// What to offer after a publish: the view page, a hint that no link exists yet, or nothing when
// the caller may not read the link or the lookup failed. The publish itself succeeded either way.
type PublishedViewLink =
  | { readonly kind: "link"; readonly url: string }
  | { readonly kind: "none" }
  | { readonly kind: "unknown" };

type PublishState =
  | { readonly status: "idle" }
  | { readonly status: "planning" }
  | { readonly status: "rendering"; readonly done: number; readonly total: number }
  | { readonly status: "saving" }
  | { readonly status: "published"; readonly viewLink: PublishedViewLink }
  | { readonly status: "error"; readonly message: string };

async function findPublishedViewLink(playbookId: string): Promise<PublishedViewLink> {
  try {
    const { viewLink } = await getViewLink(playbookId);
    return viewLink === null ? { kind: "none" } : { kind: "link", url: `/v/${viewLink.token}` };
  } catch {
    return { kind: "unknown" };
  }
}

function describeError(error: unknown): string {
  return error instanceof ApiError
    ? `Publishing failed (${error.code}). Try again.`
    : "Publishing failed. Try again.";
}

function describeProgress(state: PublishState): string | null {
  switch (state.status) {
    case "idle":
    case "published":
    case "error":
      return null;
    case "planning":
      return "Publishing";
    case "rendering":
      return `Rendering ${state.done + 1} of ${state.total}`;
    case "saving":
      return "Saving the snapshot";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

// Publish button, progress, and the "Unpublished changes" badge ("Publishing" in docs/design.md).
// The plan comes from the Worker and the images are rendered from the rows it returns, so what is
// published is what is saved: an edit still waiting for its save goes out with the next publish.
export function PublishControls({
  playbookId,
  plays,
  snapshot,
  canReadViewLink,
  onPublished,
}: PublishControlsProps) {
  const [state, setState] = useState<PublishState>({ status: "idle" });
  const hasChanges =
    snapshot !== undefined && hasUnpublishedChanges(plays, snapshot?.items ?? null);
  const isBusy =
    state.status === "planning" || state.status === "rendering" || state.status === "saving";
  const progress = describeProgress(state);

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

  const publish = async () => {
    try {
      let items: SnapshotItem[];
      try {
        items = await collectItems();
      } catch (error: unknown) {
        // An upload answers 409 when a save moved the play's version after the plan, most often
        // this coach's own autosave landing while the images render. One fresh plan picks that
        // save up; a second 409 is reported like any other failure.
        if (!(error instanceof ApiError && error.code === "version_conflict")) throw error;
        items = await collectItems();
      }
      setState({ status: "saving" });
      const published = await createSnapshot(playbookId, { items });
      if (published.snapshot === null) throw new Error("the snapshot was not created");
      await onPublished(published.snapshot);
      const viewLink = canReadViewLink
        ? await findPublishedViewLink(playbookId)
        : { kind: "unknown" as const };
      setState({ status: "published", viewLink });
    } catch (error: unknown) {
      setState({ status: "error", message: describeError(error) });
    }
  };

  return (
    <div className="publish-controls">
      <span className="publish-status" role="status">
        {progress}
        {state.status === "error" && <span className="publish-status-error">{state.message}</span>}
        {state.status === "published" && !hasChanges && (
          <>
            Published
            {state.viewLink.kind === "link" && (
              <a href={state.viewLink.url} target="_blank" rel="noreferrer">
                Open view page
              </a>
            )}
            {state.viewLink.kind === "none" && (
              <span className="muted">Create a view link in Share to hand it to players</span>
            )}
          </>
        )}
        {hasChanges && !isBusy && <span className="publish-badge">Unpublished changes</span>}
      </span>
      <button
        type="button"
        className="button button-small button-primary"
        disabled={isBusy}
        onClick={() => void publish()}
      >
        Publish
      </button>
    </div>
  );
}
