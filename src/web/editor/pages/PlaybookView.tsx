import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import type { PlaybookResponse, PublishedSnapshot, ViewLink } from "../../../shared/api";
import { hasUnpublishedChanges, publishablePlays } from "../../../shared/publishing";
import { isRoleAllowed } from "../../../shared/roles";
import { describePlayCount, formatPublishedAt } from "../../published/format";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import type { PublishedLinks } from "../../published/types";
import { AppHeader } from "../AppHeader";
import { ApiError, getPlaybook, getSnapshot, getViewLink, renamePlaybook } from "../api";
import { CoachesDialog } from "../playbook/CoachesDialog";
import { ModeSwitch } from "../playbook/ModeSwitch";
import { PlaybookSwitcher } from "../playbook/PlaybookSwitcher";
import { PlaybookTitle } from "../playbook/PlaybookTitle";
import { PlaybookUnavailable } from "../playbook/PlaybookUnavailable";
import { copyToClipboard, ShareDialog, viewUrl } from "../playbook/ShareDialog";
import { usePublish } from "../playbook/usePublish";
import { useRouterPlayNavigation } from "../playbook/useRouterPlayNavigation";
import { useOneTimeFlag } from "../ui/useOneTimeFlag";

type Loaded = {
  readonly playbook: PlaybookResponse;
  readonly snapshot: PublishedSnapshot | null;
};

type ViewState =
  | { readonly status: "loading" }
  | { readonly status: "not-found" }
  | { readonly status: "error" }
  | ({ readonly status: "ready" } & Loaded);

// What was loaded, with the playbook it was loaded for. One page serves every /playbooks/<id>, and
// an answer can arrive after the coach went on to another playbook.
type Outcome = {
  readonly playbookId: string;
  readonly view: ViewState;
};

/** Where a coach of the playbook reads its published version: the images behind the session. */
export function publishedLinks(playbookId: string): PublishedLinks {
  return {
    imageUrl: (item) =>
      `/api/playbooks/${encodeURIComponent(playbookId)}/snapshot-images/${encodeURIComponent(item.playId)}?v=${item.version}`,
    overviewHref: `/playbooks/${playbookId}`,
  };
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
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Until the playbook in the address has answered, the page is loading, whatever it showed before.
  const state: ViewState =
    outcome?.playbookId === playbookId ? outcome.view : { status: "loading" };

  useEffect(() => {
    const controller = new AbortController();
    load(playbookId, controller.signal)
      .then((loaded) => setOutcome({ playbookId, view: { status: "ready", ...loaded } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const isNotFound = error instanceof ApiError && error.status === 404;
        setOutcome({ playbookId, view: { status: isNotFound ? "not-found" : "error" } });
      });
    return () => controller.abort();
  }, [playbookId]);

  // Read again under the page, without passing through "loading": after a publish from here, and
  // when a diagram did not load because another coach published meanwhile. The answer is taken
  // only while the page still shows the playbook it was asked for: a publish can end after the
  // coach opened another one, and its answer must not put this playbook under that address.
  const refresh = async () => {
    try {
      const loaded = await load(playbookId);
      setOutcome((current) =>
        current?.playbookId === playbookId && current.view.status === "ready"
          ? { playbookId, view: { status: "ready", ...loaded } }
          : current,
      );
    } catch {
      // The page keeps what it shows: a failed request says nothing about the playbook.
    }
  };

  switch (state.status) {
    case "loading":
      return <AppHeader />;
    case "not-found":
    case "error":
      return <PlaybookUnavailable reason={state.status} />;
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

function PublishedView({ loaded, snapshot, onRefresh }: PublishedViewProps) {
  const { playbook, role } = loaded;
  const navigate = useNavigate();
  const navigation = useRouterPlayNavigation();
  const publisher = usePublish(playbook.id);
  const [title, setTitle] = useState(playbook.title);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isCoachesOpen, setIsCoachesOpen] = useState(false);
  // The players' link, for the owner: null while there is none, undefined until it is known.
  const [viewLink, setViewLink] = useState<ViewLink | null | undefined>(undefined);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  // Edit sends the page here after a publish, and a publish from this page sets it too.
  const cameFromPublish = useOneTimeFlag("justPublished");
  const [wasJustPublished, setWasJustPublished] = useState(cameFromPublish);
  const canShare = isRoleAllowed(role, "manage-view-link");
  // The editor's counterpart of Share: who is in the playbook, and leaving it.
  const canLeave = isRoleAllowed(role, "leave-playbook");
  const canPublish = isRoleAllowed(role, "publish");
  // Whether Edit holds changes the players have not got.
  const hasChanges = hasUnpublishedChanges(publishablePlays(loaded), snapshot.items);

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
        <ModeSwitch
          playbookId={playbook.id}
          mode="view"
          editLabel={isRoleAllowed(role, "edit-plays") ? "Edit" : "Draft"}
          canView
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
        {canLeave && (
          <button
            type="button"
            className="button button-small"
            onClick={() => setIsCoachesOpen(true)}
          >
            Coaches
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
                `${canPublish ? "Edit" : "The draft"} holds changes that are not published. Players still see this version.`}
            </span>
            {canPublish && (
              <button
                type="button"
                className="button button-small button-primary"
                disabled={publisher.isBusy}
                onClick={() => void publish()}
              >
                Publish
              </button>
            )}
          </div>
        ) : (
          wasJustPublished && (
            <div className="published-banner notice" role="status">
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
          links={publishedLinks(playbook.id)}
          navigation={navigation}
          overviewHeader={
            <p className="published-meta">
              {describePlayCount(snapshot.items.length)}, published{" "}
              {formatPublishedAt(snapshot.publishedAt)}
            </p>
          }
          playTitleLevel="h2"
          onImageError={() => void onRefresh()}
        />
      </div>
      {canLeave && (
        <CoachesDialog
          playbook={isCoachesOpen ? { id: playbook.id, title } : null}
          onLeft={() => void navigate("/playbooks", { replace: true })}
          onClose={() => setIsCoachesOpen(false)}
        />
      )}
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
          // Read again, the playbook comes with the editor's role, which takes this dialog away.
          onTransferred={() => {
            setIsShareOpen(false);
            void onRefresh();
          }}
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
        />
      )}
    </>
  );
}
