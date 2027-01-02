import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import type {
  Play,
  PlaybookResponse,
  PlayLink,
  PublishedSnapshot,
  ViewLink,
} from "../../../shared/api";
import { hasUnpublishedChanges, publishablePlays } from "../../../shared/publishing";
import { isAllowedIn, isOpenIn } from "../../../shared/roles";
import { PageLoading } from "../../PageLoading";
import { PdfLink, PngAction } from "../../published/Export";
import { LinkIcon } from "../../published/icons";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import { recordUsage } from "../../usage/usage";
import { useDocumentTitle } from "../../useDocumentTitle";
import { AppHeader } from "../AppHeader";
import {
  ApiError,
  getPlaybook,
  getPlayLinks,
  getSnapshot,
  getViewLink,
  patchPlay,
  renamePlaybook,
} from "../api";
import { EditorsDialog } from "../playbook/EditorsDialog";
import { InfoDialog } from "../playbook/InfoDialog";
import { ModeSwitch, PLAY_NOT_IN_VIEW, type PlayNotInView } from "../playbook/ModeSwitch";
import { PlaybookSwitcher } from "../playbook/PlaybookSwitcher";
import { PlaybookTitle } from "../playbook/PlaybookTitle";
import { PlaybookUnavailable } from "../playbook/PlaybookUnavailable";
import { PlayLinkDialog } from "../playbook/PlayLinkDialog";
import { useOpenPlaybookId, usePlaybookPlace } from "../playbook/place";
import { copyToClipboard, ShareDialog, viewUrl } from "../playbook/ShareDialog";
import { SuspendedNotice } from "../playbook/SuspendedNotice";
import { usePublish } from "../playbook/usePublish";
import { usePublishedLinks } from "../playbook/usePublishedLinks";
import { useRouterPlayNavigation } from "../playbook/useRouterPlayNavigation";
import { ViewPlayHead } from "../playbook/ViewPlayHead";
import { MoreIcon, ShareIcon } from "../ui/icons";
import { useOneTimeFlag, useOneTimeValue } from "../ui/useOneTimeFlag";
import { usePopover } from "../ui/usePopover";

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
// an answer can arrive after the user went on to another playbook.
type Outcome = {
  readonly playbookId: string;
  readonly view: ViewState;
};

async function load(playbookId: string, signal?: AbortSignal): Promise<Loaded> {
  const [playbook, { snapshot }] = await Promise.all([
    getPlaybook(playbookId, signal),
    getSnapshot(playbookId, signal),
  ]);
  return { playbook, snapshot };
}

// View, at /playbooks/<id>: the published version of a playbook as the viewers see it. It is what
// a member opens a playbook to, and where the playbook is shared and printed. A playbook that was
// never published has nothing to show here and opens in Edit.
export function PlaybookView() {
  const place = usePlaybookPlace();
  const playbookId = useOpenPlaybookId();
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
  // when a diagram did not load because another editor published meanwhile. The answer is taken
  // only while the page still shows the playbook it was asked for: a publish can end after the
  // user opened another one, and its answer must not put this playbook under that address.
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
      return (
        <>
          <AppHeader />
          <PageLoading />
        </>
      );
    case "not-found":
    case "error":
      return <PlaybookUnavailable reason={state.status} />;
    case "ready":
      if (state.snapshot === null) {
        // Edit is where an unpublished playbook is worked on. A suspended playbook has no Edit.
        return isAllowedIn(state.playbook.playbook, state.playbook.role, "edit-plays") ? (
          <Navigate to={place.editPath(playbookId)} replace />
        ) : (
          <NothingPublished key={playbookId} loaded={state.playbook} />
        );
      }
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

type NothingPublishedProps = {
  readonly loaded: PlaybookResponse;
};

// What everyone in a suspended playbook that was never published sees: that it is there, who is
// in it, and that there is nothing to read. The owner has no Editors dialog to leave through.
function NothingPublished({ loaded }: NothingPublishedProps) {
  const { playbook, role } = loaded;
  useDocumentTitle(playbook.title);
  const place = usePlaybookPlace();
  const navigate = useNavigate();
  const [isEditorsOpen, setIsEditorsOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <>
      <AppHeader
        breadcrumb={
          <>
            <PlaybookTitle title={playbook.title} canRename={false} onRename={() => {}} />
            {place.isSignedIn && <PlaybookSwitcher currentId={playbook.id} />}
          </>
        }
      >
        {isAllowedIn(playbook, role, "leave-playbook") && (
          <button
            type="button"
            className="button button-small"
            onClick={() => setIsEditorsOpen(true)}
          >
            Editors
          </button>
        )}
        <button type="button" className="button button-small" onClick={() => setIsInfoOpen(true)}>
          Details
        </button>
      </AppHeader>
      <main className="page">
        <SuspendedNotice />
        <div className="empty">
          <p>Nothing is published yet.</p>
        </div>
      </main>
      <EditorsDialog
        playbook={isEditorsOpen ? { id: playbook.id, title: playbook.title } : null}
        onLeft={() => void navigate("/playbooks", { replace: true })}
        onClose={() => setIsEditorsOpen(false)}
      />
      <InfoDialog
        playbook={playbook}
        title={playbook.title}
        role={role}
        draft={null}
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />
    </>
  );
}

type PublishedViewProps = {
  readonly loaded: PlaybookResponse;
  readonly snapshot: PublishedSnapshot;
  readonly onRefresh: () => Promise<void>;
};

// What the View tab of Edit left in the navigation, if it left anything: the state of a history
// entry is not this page's to trust, so it is read as the shape it has to have.
function toPlayNotInView(value: unknown): PlayNotInView | null {
  if (typeof value !== "object" || value === null) return null;
  const { title, reason } = value as Record<string, unknown>;
  if (typeof title !== "string") return null;
  if (reason !== "hidden" && reason !== "unpublished") return null;
  return { title, reason };
}

function PublishedView({ loaded, snapshot, onRefresh }: PublishedViewProps) {
  const { playbook, role } = loaded;
  const place = usePlaybookPlace();
  const navigate = useNavigate();
  const navigation = useRouterPlayNavigation();
  const links = usePublishedLinks(playbook.id, snapshot);
  const publisher = usePublish(playbook.id);
  const moreMenu = usePopover({ align: "end" });
  const [title, setTitle] = useState(playbook.title);
  useDocumentTitle(title);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  // Share was opened by a "Copy link" the browser refused, and says so (see the banner).
  const [wasCopyRefused, setWasCopyRefused] = useState(false);
  const [isEditorsOpen, setIsEditorsOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  // The view link, for the owner: null while there is none, undefined until it is known.
  const [viewLink, setViewLink] = useState<ViewLink | null | undefined>(undefined);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  // Edit sends the page here after a publish, and a publish from this page sets it too.
  const cameFromPublish = useOneTimeFlag("justPublished");
  // The View tab of Edit sends the page here, to the overview, when the play that was open there
  // is not in the published version, and the page says why the play did not come along.
  const playNotInView = toPlayNotInView(useOneTimeValue(PLAY_NOT_IN_VIEW));
  const [wasJustPublished, setWasJustPublished] = useState(cameFromPublish);
  const canShare = isAllowedIn(playbook, role, "manage-view-link");
  // Share opens wherever the owner has it. Where the place has no links to turn on (the sample),
  // the page does not point to them either.
  const canTurnOnLink = canShare && isOpenIn(place.kind, "manage-view-link");
  // The link of one play, which the owner turns on from the play itself. Not where the place has
  // no links (the sample), and not in a suspended playbook, whose links are closed.
  const canLinkPlays =
    isAllowedIn(playbook, role, "manage-play-links") && isOpenIn(place.kind, "manage-play-links");
  // The plays that have a link, for the owner: undefined until they are known.
  const [playLinks, setPlayLinks] = useState<readonly PlayLink[] | undefined>(undefined);
  // The play whose link dialog is open.
  const [linkedPlayId, setLinkedPlayId] = useState<string | null>(null);
  // The editor's counterpart of Share: who is in the playbook, and leaving it.
  const canLeave = isAllowedIn(playbook, role, "leave-playbook");
  // A suspended playbook has this page only: no Edit to switch to, and no word of what is not
  // published.
  const canEdit = isAllowedIn(playbook, role, "edit-plays");
  // Whether Edit holds changes the viewers have not got.
  const hasChanges = canEdit && hasUnpublishedChanges(publishablePlays(loaded), snapshot.items);
  // The play on the screen, with the number it has in the playbook, for the header's Export.
  const openIndex = snapshot.items.findIndex((item) => item.playId === navigation.openPlayId);
  const openItem = snapshot.items[openIndex];
  const openPlay = openItem === undefined ? null : { item: openItem, number: openIndex + 1 };
  // Looked up in the snapshot and not kept: a play that a publish took out has no link to show.
  const linkedPlay = snapshot.items.find((item) => item.playId === linkedPlayId) ?? null;

  useEffect(() => {
    if (!canShare) return;
    const controller = new AbortController();
    getViewLink(playbook.id, controller.signal)
      .then((response) => setViewLink(response.viewLink))
      .catch(() => {});
    return () => controller.abort();
  }, [canShare, playbook.id]);

  useEffect(() => {
    if (!canLinkPlays) return;
    const controller = new AbortController();
    getPlayLinks(playbook.id, controller.signal)
      .then((response) => setPlayLinks(response.playLinks))
      .catch(() => {});
    return () => controller.abort();
  }, [canLinkPlays, playbook.id]);

  // The new title shows at once and goes back if the Worker does not take it.
  const renameTo = (next: string) => {
    const previous = title;
    setTitle(next);
    setRenameError(null);
    renamePlaybook(playbook.id, { title: next }).catch(() => {
      setTitle(previous);
      setRenameError(`Couldn't rename the playbook to "${next}". Try again.`);
    });
  };

  // The name of a play is the draft's, and View is the published version: the new name is saved
  // to the draft, and the page reads the playbook again, which is how it comes to say that the
  // draft holds a change the viewers have not got.
  const renamePlayTo = async (play: Play, next: string) => {
    setRenameError(null);
    try {
      const result = await patchPlay(play.id, { version: play.version, title: next });
      if (result.outcome !== "saved") throw new Error(result.outcome);
    } catch {
      setRenameError(`Couldn't rename the play to "${next}". Try again.`);
    }
    await onRefresh();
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
        isOverPlay={openPlay !== null}
        tabs={
          canEdit && openPlay === null ? (
            <ModeSwitch
              playbookId={playbook.id}
              mode="view"
              canView
              openPlayId={null}
              shape="tabs"
            />
          ) : undefined
        }
        breadcrumb={
          <>
            <PlaybookTitle
              title={title}
              canRename={
                isAllowedIn(playbook, role, "rename-playbook") &&
                isOpenIn(place.kind, "rename-playbook")
              }
              onRename={renameTo}
            />
            {place.isSignedIn && <PlaybookSwitcher currentId={playbook.id} />}
          </>
        }
      >
        {canShare && (
          <button
            type="button"
            className="button button-small"
            onClick={() => setIsShareOpen(true)}
          >
            <ShareIcon />
            Share
          </button>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label="More actions"
          {...moreMenu.triggerProps}
        >
          <MoreIcon />
        </button>
        <div className="popover menu" {...moreMenu.popoverProps}>
          {links !== null && (
            <PdfLink
              className="menu-item"
              isMenuItem
              printHref={place.printPath(playbook.id)}
              links={links}
            />
          )}
          {canLeave && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                moreMenu.close();
                setIsEditorsOpen(true);
              }}
            >
              Editors
            </button>
          )}
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              moreMenu.close();
              setIsInfoOpen(true);
            }}
          >
            Details
          </button>
        </div>
      </AppHeader>
      <div className="published-page">
        {playbook.suspendedAt !== null && <SuspendedNotice />}
        {renameError !== null && (
          <p className="published-banner notice notice-error" role="status">
            {renameError}
          </p>
        )}
        {playNotInView !== null && openPlay === null && (
          <p className="published-banner notice" role="status">
            {playNotInView.reason === "hidden"
              ? `"${playNotInView.title}" is hidden from viewers, so it isn't in View.`
              : `"${playNotInView.title}" isn't published yet, so it isn't in View.`}
          </p>
        )}
        {hasChanges ? (
          <div className="published-banner notice notice-warn" role="status">
            <span>
              {publisher.message ??
                "There are unpublished changes in Edit. Viewers still see this version."}
            </span>
            <button
              type="button"
              className="button button-small"
              disabled={publisher.isBusy}
              onClick={() => void publish()}
            >
              Publish
            </button>
          </div>
        ) : (
          wasJustPublished && (
            <div className="published-banner notice" role="status">
              {viewLink == null ? (
                <>
                  <span>
                    Published.
                    {canTurnOnLink &&
                      " Turn on the view link so anyone with it can see the playbook."}
                  </span>
                  {canTurnOnLink && (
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
                  <span>Published. Anyone with the link now sees this version.</span>
                  <button
                    type="button"
                    className="button button-small"
                    // Where the browser refuses the clipboard, Share opens on the link in a
                    // field to select and copy by hand, and says why it opened.
                    onClick={() =>
                      copyToClipboard(
                        viewUrl(viewLink),
                        () => {
                          recordUsage({ name: "link_copied", link: "view" });
                          setIsLinkCopied(true);
                        },
                        () => {
                          setWasCopyRefused(true);
                          setIsShareOpen(true);
                        },
                      )
                    }
                  >
                    {isLinkCopied ? "Copied" : "Copy link"}
                  </button>
                </>
              )}
            </div>
          )
        )}
        {/* Null only for the moment a page with the API in it takes to read the images. */}
        {links !== null && (
          <PublishedPlaybook
            title={title}
            snapshot={snapshot}
            layout="screen"
            links={links}
            navigation={navigation}
            // The header holds the title, and Details says when the playbook was published and
            // by whom: the plays start right under it.
            overviewHeader={null}
            playTitleLevel="h2"
            playHead={(play) => (
              <ViewPlayHead
                play={play}
                draft={canEdit ? loaded.plays.find((p) => p.id === play.item.playId) : undefined}
                onRename={(draft, next) => void renamePlayTo(draft, next)}
                modeSwitch={
                  canEdit && (
                    <ModeSwitch
                      playbookId={playbook.id}
                      mode="view"
                      canView
                      openPlayId={play.item.playId}
                      shape="segmented"
                    />
                  )
                }
                actions={
                  <>
                    {canLinkPlays && (
                      <button
                        type="button"
                        className="play-bar-action"
                        onClick={() => setLinkedPlayId(play.item.playId)}
                      >
                        <LinkIcon />
                        Play link
                      </button>
                    )}
                    <PngAction
                      className="play-bar-action"
                      playbookTitle={title}
                      links={links}
                      play={play}
                    />
                  </>
                }
              />
            )}
            onImageError={() => void onRefresh()}
          />
        )}
      </div>
      <InfoDialog
        playbook={playbook}
        title={title}
        role={role}
        draft={
          canEdit
            ? {
                plays: loaded.plays.length,
                hiddenPlays: loaded.plays.filter((play) => play.hidden).length,
                templates: loaded.templates.length,
              }
            : null
        }
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />
      {canLeave && (
        <EditorsDialog
          playbook={isEditorsOpen ? { id: playbook.id, title } : null}
          onLeft={() => void navigate("/playbooks", { replace: true })}
          onClose={() => setIsEditorsOpen(false)}
        />
      )}
      {canLinkPlays && (
        <PlayLinkDialog
          playbookId={playbook.id}
          play={linkedPlay}
          diagramUrl={linkedPlay === null || links === null ? null : links.imageUrl(linkedPlay)}
          playLink={
            playLinks === undefined
              ? undefined
              : (playLinks.find((link) => link.playId === linkedPlayId) ?? null)
          }
          onChange={(next) =>
            setPlayLinks((current = []) => [
              ...current.filter((link) => link.playId !== linkedPlayId),
              ...(next === null ? [] : [next]),
            ])
          }
          onClose={() => setLinkedPlayId(null)}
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
          wasCopyRefused={wasCopyRefused}
          onClose={() => {
            setIsShareOpen(false);
            setWasCopyRefused(false);
          }}
        />
      )}
    </>
  );
}
