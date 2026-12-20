import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import type {
  PlaybookResponse,
  PublishedItem,
  PublishedSnapshot,
  ViewLink,
} from "../../../shared/api";
import { hasUnpublishedChanges } from "../../../shared/publishing";
import { isRoleAllowed } from "../../../shared/roles";
import { describePlayCount, formatPublishedAt } from "../../published/format";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import type { PublishedLinks } from "../../published/types";
import { AppHeader } from "../AppHeader";
import { ApiError, getPlaybook, getSnapshot, getViewLink, renamePlaybook } from "../api";
import { ModeSwitch } from "../playbook/ModeSwitch";
import { PlaybookSwitcher } from "../playbook/PlaybookSwitcher";
import { PlaybookTitle } from "../playbook/PlaybookTitle";
import { copyToClipboard, ShareDialog, viewUrl } from "../playbook/ShareDialog";
import { usePublish } from "../playbook/usePublish";
import { useRouterPlayNavigation } from "../playbook/useRouterPlayNavigation";

type Loaded = {
  readonly playbook: PlaybookResponse;
  readonly snapshot: PublishedSnapshot | null;
};

type ViewState =
  | { readonly status: "loading" }
  | { readonly status: "not-found" }
  | { readonly status: "error" }
  | ({ readonly status: "ready" } & Loaded);

/** The image of a published play, for a coach of the playbook. */
export function publishedImageUrl(playbookId: string, item: PublishedItem): string {
  return `/api/playbooks/${encodeURIComponent(playbookId)}/snapshot-images/${encodeURIComponent(item.playId)}?v=${item.version}`;
}

async function load(playbookId: string, signal?: AbortSignal): Promise<Loaded> {
  const [playbook, { snapshot }] = await Promise.all([
    getPlaybook(playbookId, signal),
    getSnapshot(playbookId, signal),
  ]);
  return { playbook, snapshot };
}

// /playbooks/<id>: View, the published version of a playbook as the players see it. It is what a
// coach opens a playbook to, and where the playbook is shared and printed. A playbook that was
// never published has nothing to show here and opens in Edit.
export function PlaybookView() {
  const { id } = useParams();
  const playbookId = id ?? "";
  const [state, setState] = useState<ViewState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    load(playbookId, controller.signal)
      .then((loaded) => setState({ status: "ready", ...loaded }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const isNotFound = error instanceof ApiError && error.status === 404;
        setState({ status: isNotFound ? "not-found" : "error" });
      });
    return () => controller.abort();
  }, [playbookId]);

  // Read again under the page, without passing through "loading": after a publish from here, and
  // when a diagram did not load because another coach published meanwhile.
  const refresh = async () => {
    try {
      const loaded = await load(playbookId);
      setState({ status: "ready", ...loaded });
    } catch {
      // The page keeps what it shows: a failed request says nothing about the playbook.
    }
  };

  switch (state.status) {
    case "loading":
      return <AppHeader />;
    case "not-found":
      return (
        <>
          <AppHeader />
          <main className="page">
            <h1>Playbook not found</h1>
            <p>
              It may have been deleted, or you are not a member of it.{" "}
              <Link to="/playbooks">Back to your playbooks</Link>.
            </p>
          </main>
        </>
      );
    case "error":
      return (
        <>
          <AppHeader />
          <main className="page">
            <p className="notice notice-error">
              The playbook could not be loaded. Reload the page.
            </p>
          </main>
        </>
      );
    case "ready":
      if (state.snapshot === null) return <Navigate to={`/playbooks/${playbookId}/edit`} replace />;
      return (
        <PublishedView
          key={playbookId}
          loaded={state.playbook}
          snapshot={state.snapshot}
          onRefresh={refresh}
        />
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

type PublishedViewProps = {
  readonly loaded: PlaybookResponse;
  readonly snapshot: PublishedSnapshot;
  readonly onRefresh: () => Promise<void>;
};

// What a publish would take of the playbook as it is saved now: the plays that are not hidden,
// each with its version and its tags. Compared with the snapshot, it says whether Edit holds
// changes the players have not got.
function publishableOf({ plays, tags, playTagIds }: PlaybookResponse) {
  return plays
    .filter((play) => !play.hidden)
    .map((play) => {
      const carried = playTagIds[play.id] ?? [];
      return {
        id: play.id,
        version: play.version,
        tags: tags
          .filter((tag) => carried.includes(tag.id))
          .map(({ name, color }) => ({ name, color })),
      };
    });
}

function PublishedView({ loaded, snapshot, onRefresh }: PublishedViewProps) {
  const { playbook, role } = loaded;
  const location = useLocation();
  const navigation = useRouterPlayNavigation();
  const publisher = usePublish(playbook.id);
  const [title, setTitle] = useState(playbook.title);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  // The players' link, for the owner: null while there is none, undefined until it is known.
  const [viewLink, setViewLink] = useState<ViewLink | null | undefined>(undefined);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  // Edit sends the page here after a publish, and a publish from this page sets it too.
  const [wasJustPublished, setWasJustPublished] = useState(
    (location.state as { justPublished?: boolean } | null)?.justPublished === true,
  );
  const canShare = isRoleAllowed(role, "manage-view-link");
  const hasChanges = hasUnpublishedChanges(publishableOf(loaded), snapshot.items);

  useEffect(() => {
    if (!canShare) return;
    const controller = new AbortController();
    getViewLink(playbook.id, controller.signal)
      .then((response) => setViewLink(response.viewLink))
      .catch(() => {});
    return () => controller.abort();
  }, [canShare, playbook.id]);

  // The new title shows at once and goes back if the Worker does not take it.
  const renameTo = (next: string) => {
    const previous = title;
    setTitle(next);
    setRenameError(null);
    renamePlaybook(playbook.id, { title: next }).catch(() => {
      setTitle(previous);
      setRenameError(`The playbook could not be renamed to "${next}". Try again.`);
    });
  };

  const publish = async () => {
    const published = await publisher.publish();
    if (published === null) return;
    await onRefresh();
    setWasJustPublished(true);
  };

  const links: PublishedLinks = {
    imageUrl: (item) => publishedImageUrl(playbook.id, item),
    overviewHref: `/playbooks/${playbook.id}`,
  };

  return (
    <>
      <AppHeader
        breadcrumb={
          <>
            <PlaybookTitle
              title={title}
              canRename={isRoleAllowed(role, "rename-playbook")}
              onRename={renameTo}
            />
            <PlaybookSwitcher currentId={playbook.id} />
          </>
        }
      >
        <ModeSwitch playbookId={playbook.id} mode="view" canView />
        {canShare && (
          <button
            type="button"
            className="button button-small"
            onClick={() => setIsShareOpen(true)}
          >
            Share
          </button>
        )}
        <Link to={`/playbooks/${playbook.id}/print`} className="button button-small">
          PDF
        </Link>
      </AppHeader>
      <div className="published-page">
        {renameError !== null && (
          <p className="published-banner notice notice-error" role="status">
            {renameError}
          </p>
        )}
        {hasChanges ? (
          <div className="published-banner notice notice-warn" role="status">
            <span>
              {publisher.message ??
                "Edit holds changes that are not published. Players still see this version."}
            </span>
            <button
              type="button"
              className="button button-small button-primary"
              disabled={publisher.isBusy}
              onClick={() => void publish()}
            >
              Publish
            </button>
          </div>
        ) : (
          wasJustPublished && (
            <div className="published-banner notice notice-done" role="status">
              {viewLink == null ? (
                <>
                  <span>Published.{canShare && " Players need the link to see it."}</span>
                  {canShare && (
                    <button
                      type="button"
                      className="button button-small"
                      onClick={() => setIsShareOpen(true)}
                    >
                      Share
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span>Published. Players see this version at the link you shared.</span>
                  <button
                    type="button"
                    className="button button-small"
                    onClick={() => copyToClipboard(viewUrl(viewLink), () => setIsLinkCopied(true))}
                  >
                    {isLinkCopied ? "Copied" : "Copy link"}
                  </button>
                </>
              )}
            </div>
          )
        )}
        <PublishedPlaybook
          title={title}
          snapshot={snapshot}
          layout="screen"
          links={links}
          navigation={navigation}
          overviewHeader={
            <p className="published-meta">
              {describePlayCount(snapshot.items.length)}, published{" "}
              {formatPublishedAt(snapshot.publishedAt)}
            </p>
          }
          onImageError={() => void onRefresh()}
        />
      </div>
      {canShare && (
        <ShareDialog
          playbookId={playbook.id}
          title={title}
          snapshot={snapshot}
          viewLink={viewLink ?? null}
          onViewLinkChange={(next) => {
            setViewLink(next);
            setIsLinkCopied(false);
          }}
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
        />
      )}
    </>
  );
}
