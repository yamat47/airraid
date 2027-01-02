import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useEffect, useState } from "react";
import type { Play } from "../../../shared/api";
import { Notes } from "../../published/Notes";

type ReadPlayProps = {
  readonly play: Play;
};

// PROTOTYPE. The open play as it is read: its diagram as a picture and its note as a reader gets
// it, drawn from the play as it stands.
export function ReadPlay({ play }: ReadPlayProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    let objectUrl: string | null = null;
    renderPlayToPng(migratePlayData(play.data), {
      width: 1600,
      themeFrom: document.documentElement,
    })
      .then((blob) => {
        if (!isCurrent) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
  }, [play.data]);

  return (
    <article className="play-body play-read">
      <div className="play-stage">
        {url !== null && <img src={url} alt={`Diagram of ${play.title}`} />}
      </div>
      <div className="play-side">
        <div className="play-text">
          {play.notes.trim() === "" ? (
            <p className="play-text-notes play-text-notes-empty">No notes for this play.</p>
          ) : (
            <Notes className="play-text-notes" text={play.notes} />
          )}
        </div>
      </div>
    </article>
  );
}
