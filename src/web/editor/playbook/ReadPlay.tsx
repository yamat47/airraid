import { type RefObject, useEffect, useRef } from "react";
import type { Play } from "../../../shared/api";
import { PlayBody } from "../../published/PlayBody";
import { recordUsage } from "../../usage/usage";
import { renderDiagram } from "./renderDiagram";
import { useDiagramImage } from "./useDiagramImage";

type ReadPlayProps = {
  readonly play: Play;
  /** The plays to move among, in the list's order: under a filter, the ones it leaves. */
  readonly plays: readonly Play[];
  readonly onSelect: (playId: string) => void;
  /** The part of the page whose arrow keys move between the plays. */
  readonly keyScope: RefObject<HTMLElement | null>;
};

// View of the open play: its diagram as a picture and its note as a reader gets it, in the form
// the view page has (PlayBody). It is the play as it stands, drawn here from what Edit holds, so
// a play reads the same whether or not the viewers have it yet.
export function ReadPlay({ play, plays, onSelect, keyScope }: ReadPlayProps) {
  const image = useDiagramImage(play.data);
  const index = plays.findIndex((other) => other.id === play.id);
  const previous = index > 0 ? plays[index - 1] : undefined;
  const next = index >= 0 ? plays[index + 1] : undefined;

  // A play is recorded when it comes up, not again while it stays up and the list around it
  // changes.
  const position = index + 1;
  const playCount = plays.length;
  const recordedPlayIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (recordedPlayIdRef.current === play.id) return;
    recordedPlayIdRef.current = play.id;
    recordUsage({ name: "play_opened", position, plays: playCount });
  }, [play.id, position, playCount]);

  // The plays one swipe away are drawn while this one is read, so the swipe shows a diagram and
  // not an empty frame.
  const previousData = previous?.data;
  const nextData = next?.data;
  useEffect(() => {
    for (const data of [previousData, nextData]) {
      if (data !== undefined) renderDiagram(data).catch(() => {});
    }
  }, [previousData, nextData]);

  return (
    <>
      {image.status === "failed" && (
        <p className="notice notice-error play-read-failure" role="alert">
          Couldn't draw the diagram. Open the play in Edit to see it.
        </p>
      )}
      <PlayBody
        playId={play.id}
        title={play.title === "" ? "Untitled play" : play.title}
        notes={play.notes}
        imageUrl={image.status === "drawn" ? image.url : null}
        onPrevious={previous === undefined ? undefined : () => onSelect(previous.id)}
        onNext={next === undefined ? undefined : () => onSelect(next.id)}
        keyScope={keyScope}
      />
    </>
  );
}
