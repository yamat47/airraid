import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { PlaybookResponse, PublishedSnapshot } from "../../../shared/api";
import { isAllowedIn } from "../../../shared/roles";
import { PageLoading } from "../../PageLoading";
import { PdfLink } from "../../published/Export";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import { useDocumentTitle } from "../../useDocumentTitle";
import { AppHeader } from "../AppHeader";
import { getSnapshot } from "../api";
import { EditorsDialog } from "../playbook/EditorsDialog";
import { InfoDialog } from "../playbook/InfoDialog";
import { PlaybookSwitcher } from "../playbook/PlaybookSwitcher";
import { PlaybookTitle } from "../playbook/PlaybookTitle";
import { PlaybookUnavailable } from "../playbook/PlaybookUnavailable";
import { usePlaybookPlace } from "../playbook/place";
import { SuspendedNotice } from "../playbook/SuspendedNotice";
import { usePublishedLinks } from "../playbook/usePublishedLinks";
import { useRouterPlayNavigation } from "../playbook/useRouterPlayNavigation";
import { MoreIcon } from "../ui/icons";
import { usePopover } from "../ui/usePopover";

type SuspendedPlaybookProps = {
  readonly loaded: PlaybookResponse;
};

// The page of a playbook the operator suspended ("Suspension" in docs/design.md). Its members
// still read it, as it was published: the plays nobody may change are not laid out to be worked
// on, so the page is the published playbook as the viewers had it, with the way out of the
// playbook and the record of it. A playbook that was never published has nothing to read.
export function SuspendedPlaybook({ loaded }: SuspendedPlaybookProps) {
  const { playbook, role } = loaded;
  useDocumentTitle(playbook.title);
  const place = usePlaybookPlace();
  const navigate = useNavigate();
  const navigation = useRouterPlayNavigation();
  const moreMenu = usePopover({ align: "end" });
  // Undefined until the Worker answered; "failed" when it did not.
  const [snapshot, setSnapshot] = useState<PublishedSnapshot | null | "failed" | undefined>(
    undefined,
  );
  const links = usePublishedLinks(
    playbook.id,
    snapshot === "failed" || snapshot === undefined ? null : snapshot,
  );
  const [isEditorsOpen, setIsEditorsOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  // The owner cannot leave, and so has no dialog to leave through.
  const canLeave = isAllowedIn(playbook, role, "leave-playbook");

  useEffect(() => {
    const controller = new AbortController();
    getSnapshot(playbook.id, controller.signal)
      .then((response) => setSnapshot(response.snapshot))
      .catch(() => {
        if (!controller.signal.aborted) setSnapshot("failed");
      });
    return () => controller.abort();
  }, [playbook.id]);

  if (snapshot === "failed") return <PlaybookUnavailable reason="error" />;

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
        <button
          type="button"
          className="icon-button"
          aria-label="More actions"
          {...moreMenu.triggerProps}
        >
          <MoreIcon />
        </button>
        <div className="popover menu" {...moreMenu.popoverProps}>
          {snapshot != null && links !== null && (
            <PdfLink
              className="menu-item"
              isMenuItem
              printHref={place.printPath(playbook.id)}
              follow={links.follow}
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
      {snapshot === null ? (
        <main className="page">
          <SuspendedNotice />
          <div className="empty">
            <p>Nothing is published yet.</p>
          </div>
        </main>
      ) : (
        <div className="published-page">
          <SuspendedNotice />
          {snapshot === undefined && <PageLoading />}
          {/* Null only for the moment a page with the API in it takes to read the images. */}
          {snapshot !== undefined && links !== null && (
            <PublishedPlaybook
              title={playbook.title}
              snapshot={snapshot}
              layout="screen"
              links={links}
              navigation={navigation}
              // The header holds the title, and Details says when the playbook was published and
              // by whom: the plays start right under it.
              overviewHeader={null}
              playTitleLevel="h2"
              // Nobody publishes a suspended playbook, so a diagram that did not load is not one
              // that a newer version replaced.
              onImageError={() => {}}
            />
          )}
        </div>
      )}
      {canLeave && (
        <EditorsDialog
          playbook={isEditorsOpen ? { id: playbook.id, title: playbook.title } : null}
          onLeft={() => void navigate("/playbooks", { replace: true })}
          onClose={() => setIsEditorsOpen(false)}
        />
      )}
      <InfoDialog
        playbook={playbook}
        title={playbook.title}
        role={role}
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />
    </>
  );
}
