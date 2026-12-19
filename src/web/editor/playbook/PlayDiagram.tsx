import { type PlayData, Playmaker } from "@yamat47/playmaker";
import "@yamat47/playmaker/styles.css";
import { useEffect, useEffectEvent, useRef } from "react";
import type { StoredPlayData } from "../../../shared/api";

/** The play the diagram shows. A new object means a load, so an edit never produces one. */
export type LoadedPlay = {
  readonly playId: string;
  readonly data: StoredPlayData;
};

type PlayDiagramProps = {
  readonly loaded: LoadedPlay;
  readonly onChange: (playId: string, data: PlayData) => void;
};

// One Playmaker for the page ("Switching plays" in docs/design.md): created once on the container,
// held in a ref, disposed on unmount. Another play is a load into the same instance, not a new one.
export function PlayDiagram({ loaded, onChange }: PlayDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playmakerRef = useRef<Playmaker | null>(null);
  // The play whose diagram the instance holds. It follows the load below, not the render: between
  // the render that names another play and the effect that loads it, an edit still belongs to the
  // diagram on the screen, and reported under the new id it would overwrite that play.
  const loadedPlayIdRef = useRef(loaded.playId);
  const handleChange = useEffectEvent((data: PlayData) => onChange(loadedPlayIdRef.current, data));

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
    loadedPlayIdRef.current = loaded.playId;
  }, [loaded.data, loaded.playId]);

  return <div ref={containerRef} className="play-diagram" />;
}
