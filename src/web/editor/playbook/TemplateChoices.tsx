import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useEffect, useState } from "react";
import type { PlayTemplate } from "../../../shared/api";

type TemplateChoicesProps = {
  readonly templates: readonly PlayTemplate[];
  readonly onChoose: (template: PlayTemplate) => void;
  /** The coach chose the empty field. */
  readonly onDraw: () => void;
};

const THUMBNAIL_WIDTH = 480;
// From here on the list does not fit the panel without scrolling, and a name is faster typed
// than looked for.
const FILTER_FROM = 9;

// A picture of the template's diagram, drawn by the library as it draws the published plays.
function TemplateThumbnail({ template }: { readonly template: PlayTemplate }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    let objectUrl: string | null = null;
    renderPlayToPng(migratePlayData(template.data), { width: THUMBNAIL_WIDTH })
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
  }, [template.data]);

  return url === null ? (
    <span className="template-choice-picture" />
  ) : (
    <img className="template-choice-picture" src={url} alt="" />
  );
}

function titleOf(template: PlayTemplate): string {
  return template.title.trim() === "" ? "Untitled template" : template.title;
}

// What a play with nothing on its field starts with: the playbook's templates, each as its
// picture and its title, or the empty field. It lies over the whole diagram, which is not drawn
// on until the coach has chosen one of the two.
export function TemplateChoices({ templates, onChoose, onDraw }: TemplateChoicesProps) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = templates.filter((template) => {
    const title = titleOf(template).toLowerCase();
    return words.every((word) => title.includes(word));
  });

  return (
    <section className="template-choices" aria-label="Start from a template">
      <div className="template-choices-panel">
        <div className="template-choices-header">
          <h3>Start from a template</h3>
          {templates.length >= FILTER_FROM && (
            <input
              type="search"
              className="template-choices-filter"
              aria-label="Find a template"
              placeholder="Find a template"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </div>
        {shown.length === 0 ? (
          <p className="muted template-choices-empty">No template has that name.</p>
        ) : (
          <ul className="template-choice-list">
            {shown.map((template) => (
              <li key={template.id}>
                <button
                  type="button"
                  className="template-choice"
                  title={titleOf(template)}
                  onClick={() => onChoose(template)}
                >
                  <TemplateThumbnail template={template} />
                  <span className="template-choice-title">{titleOf(template)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="template-choices-footer">
          <span className="muted">or</span>
          <button type="button" className="link-button template-choices-draw" onClick={onDraw}>
            draw on the empty field
          </button>
        </div>
      </div>
    </section>
  );
}
