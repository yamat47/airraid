import type { Play } from "../../../shared/api";
import { PngAction } from "../../published/Export";
import { playFileName } from "../../published/exportPng";
import { LinkIcon } from "../../published/icons";
import { useDiagramImage } from "./useDiagramImage";

type ViewActionsProps = {
  readonly play: Play;
  /** The number the play has among the plays that are published: none for a hidden play. */
  readonly number: number | null;
  readonly playbookTitle: string;
  /** Opens the dialog of the play's link, where the play has one to give. */
  readonly onPlayLink: (() => void) | undefined;
};

// What View's bar offers for the open play: the things done with a play as it is read. The PNG
// is the picture View shows, so it is the play as it stands. The link is of the play as the
// viewers have it, so a play they have not got yet has none to offer.
export function ViewActions({ play, number, playbookTitle, onPlayLink }: ViewActionsProps) {
  const image = useDiagramImage(play.data);

  return (
    <>
      {onPlayLink !== undefined && (
        <button type="button" className="play-bar-action" onClick={onPlayLink}>
          <LinkIcon />
          Play link
        </button>
      )}
      <PngAction
        className="play-bar-action"
        imageUrl={image.status === "drawn" ? image.url : null}
        fileName={playFileName(
          playbookTitle,
          number,
          play.title === "" ? "Untitled play" : play.title,
        )}
      />
    </>
  );
}
