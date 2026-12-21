import { type PlayData, Playmaker } from "@yamat47/playmaker";
import "@yamat47/playmaker/styles.css";
import { useEffect, useEffectEvent, useRef } from "react";
import type { StoredPlayData } from "../../../shared/api";
import type { SavedKind } from "./useSaver";

/**
 * What the diagram shows: a play, or a template, which is drawn the same way. A new object means
 * a load, so an edit never produces one.
 */
export type LoadedDiagram = {
  readonly kind: SavedKind;
  readonly id: string;
  readonly data: StoredPlayData;
};

type PlayDiagramProps = {
  readonly loaded: LoadedDiagram;
  /** An edit of the diagram, with the play or the template it was made in. */
  readonly onChange: (kind: SavedKind, id: string, data: PlayData) => void;
};

// One Playmaker for the page ("Switching plays" in docs/design.md): created once on the container,
// held in a ref, disposed on unmount. Another play, or a template, is a load into the same
// instance, not a new one.
export function PlayDiagram({ loaded, onChange }: PlayDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playmakerRef = useRef<Playmaker | null>(null);
  // What the instance holds the diagram of. It follows the load below, not the render: between
  // the render that names another play and the effect that loads it, an edit still belongs to the
  // diagram on the screen, and reported under the new id it would overwrite that play.
  const shownRef = useRef({ kind: loaded.kind, id: loaded.id });
  const handleChange = useEffectEvent((data: PlayData) =>
    onChange(shownRef.current.kind, shownRef.current.id, data),
  );

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const playmaker = new Playmaker(container, {
      mode: "edit",
      locale: "en",
      onChange: (data) => handleChange(data),
    });
    playmakerRef.current = playmaker;
    return () => {
      playmaker.dispose();
      playmakerRef.current = null;
    };
  }, []);

  // restorePlayData takes the persisted value as it is; like setPlayData it is a load, so the undo
  // history starts over and onChange stays quiet.
  useEffect(() => {
    playmakerRef.current?.restorePlayData(loaded.data);
    shownRef.current = { kind: loaded.kind, id: loaded.id };
  }, [loaded.data, loaded.kind, loaded.id]);

  return <div ref={containerRef} className="play-diagram" />;
}
