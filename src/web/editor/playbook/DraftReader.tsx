import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { PlaybookResponse, PublishedSnapshot } from "../../../shared/api";
import { describePlayCount } from "../../published/format";
import { PublishedPlaybook } from "../../published/PublishedPlaybook";
import { AppHeader } from "../AppHeader";
import { getSnapshot } from "../api";
import { CoachesDialog } from "./CoachesDialog";
import { ModeSwitch } from "./ModeSwitch";
import { PlaybookSwitcher } from "./PlaybookSwitcher";
import { PlaybookTitle } from "./PlaybookTitle";
import { useDraftImages } from "./useDraftImages";
import { useRouterPlayNavigation } from "./useRouterPlayNavigation";

type DraftReaderProps = {
  readonly response: PlaybookResponse;
};

// What an image is until the browser has drawn the play: one transparent pixel, which keeps the
// frame of the thumbnail empty without a broken-image mark.
const BLANK_IMAGE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "long" });

// What a viewer has where an editor has Edit: the plays as they are saved, the hidden ones among
// them, to read and not to change. The library has no editor that only shows a diagram, so the
// draft is laid out like the published version, with images this page renders itself.
export function DraftReader({ response }: DraftReaderProps) {
  const { playbook, plays, tags, playTagIds } = response;
  const navigate = useNavigate();
  const navigation = useRouterPlayNavigation();
  const images = useDraftImages(plays);
  const [isCoachesOpen, setIsCoachesOpen] = useState(false);
  // Whether anything is published, which is what View shows: undefined until it is known.
  const [isPublished, setIsPublished] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    getSnapshot(playbook.id, controller.signal)
      .then(({ snapshot }) => setIsPublished(snapshot !== null))
      .catch(() => {});
    return () => controller.abort();
  }, [playbook.id]);

  const draft: PublishedSnapshot = {
    publishedAt: playbook.updatedAt,
    items: plays.map((play) => {
      const carried = playTagIds[play.id] ?? [];
      return {
        playId: play.id,
        // The one thing the draft says of a play that the published version cannot.
        title: play.hidden ? `${play.title} (hidden from players)` : play.title,
        notes: play.notes,
        version: play.version,
        tags: tags
          .filter((tag) => carried.includes(tag.id))
          .map(({ name, color }) => ({ name, color })),
      };
    }),
  };

  return (
    <>
      <AppHeader
        breadcrumb={
          <>
            <PlaybookTitle title={playbook.title} canRename={false} onRename={() => {}} />
            <PlaybookSwitcher currentId={playbook.id} />
          </>
        }
      >
        <ModeSwitch
          playbookId={playbook.id}
          mode="edit"
          editLabel="Draft"
          canView={isPublished === true}
        />
        <button
          type="button"
          className="button button-small"
          onClick={() => setIsCoachesOpen(true)}
        >
          Coaches
        </button>
      </AppHeader>
      <div className="published-page">
        <p className="published-banner notice" role="note">
          You can view this playbook. This is the draft its editors work on; the players see what
          was published of it.
        </p>
        <PublishedPlaybook
          title={playbook.title}
          snapshot={draft}
          layout="screen"
          links={{
            imageUrl: (item) => images[item.playId] ?? BLANK_IMAGE,
            overviewHref: `/playbooks/${playbook.id}/edit`,
          }}
          navigation={navigation}
          overviewHeader={
            <p className="published-meta">
              {describePlayCount(plays.length)}, last changed{" "}
              {dateFormat.format(playbook.updatedAt)}
            </p>
          }
          playTitleLevel="h2"
          // The images are this page's own, so there is nothing to read again for one.
          onImageError={() => {}}
        />
      </div>
      <CoachesDialog
        playbook={isCoachesOpen ? { id: playbook.id, title: playbook.title } : null}
        onLeft={() => void navigate("/playbooks", { replace: true })}
        onClose={() => setIsCoachesOpen(false)}
      />
    </>
  );
}
