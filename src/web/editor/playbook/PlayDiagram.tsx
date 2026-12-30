import { migratePlayData, type PlayData, Playmaker } from "@yamat47/playmaker";
import "@yamat47/playmaker/styles.css";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { PlayTemplate, StoredPlayData } from "../../../shared/api";
import { TemplateChoices } from "./TemplateChoices";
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
  /** The templates an empty play can start from. */
  readonly templates: readonly PlayTemplate[];
};

function isEmptyDiagram(data: StoredPlayData): boolean {
  const { players, lines } = migratePlayData(data);
  return players.length === 0 && lines.length === 0;
}

// One Playmaker for the page ("Switching plays" in docs/design.md): created once on the container,
// held in a ref, disposed on unmount. Another play, or a template, is a load into the same
// instance, not a new one.
export function PlayDiagram({ loaded, onChange, templates }: PlayDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playmakerRef = useRef<Playmaker | null>(null);
  // What the instance holds the diagram of. It follows the load below, not the render: between
  // the render that names another play and the effect that loads it, an edit still belongs to the
  // diagram on the screen, and reported under the new id it would overwrite that play.
  const shownRef = useRef({ kind: loaded.kind, id: loaded.id });
  // The diagram as the last edit left it, with the load it was made on: an edit of another play
  // says nothing about this one.
  const [edited, setEdited] = useState<{ loaded: LoadedDiagram; data: PlayData } | null>(null);
  const handleChange = useEffectEvent((data: PlayData) => {
    setEdited({ loaded, data });
    if (!isEmptyDiagram(data)) setDrawnOn(null);
    onChange(shownRef.current.kind, shownRef.current.id, data);
  });
  const current = edited?.loaded === loaded ? edited.data : loaded.data;
  // The load on which the coach chose the empty field over the templates. It holds until something
  // is on the field: a play emptied again, by deleting or by Undo, is offered the templates again,
  // and so is the play when it is opened another time.
  const [drawnOn, setDrawnOn] = useState<LoadedDiagram | null>(null);
  const isEmptyPlay = loaded.kind === "play" && templates.length > 0 && isEmptyDiagram(current);
  const offersTemplates = isEmptyPlay && drawnOn !== loaded;

  // An edit, unlike opening another play: Undo takes the template off again, and the change is
  // saved like a stroke.
  const applyTemplate = (template: PlayTemplate) => {
    playmakerRef.current?.replacePlayData(migratePlayData(template.data));
  };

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

  return (
    <div className="play-diagram-frame">
      {/* Under the offer the diagram takes no pointer and no key, the toolbar included. */}
      <div ref={containerRef} className="play-diagram" inert={offersTemplates} />
      {offersTemplates && (
        <TemplateChoices
          templates={templates}
          onChoose={applyTemplate}
          onDraw={() => setDrawnOn(loaded)}
        />
      )}
      {isEmptyPlay && !offersTemplates && (
        <button
          type="button"
          className="button button-small template-choices-reopen"
          onClick={() => setDrawnOn(null)}
        >
          Start from a template
        </button>
      )}
    </div>
  );
}
