import { migratePlayData, renderPlayToPng } from "@yamat47/playmaker";
import { useEffect, useState } from "react";
import type { PlayTemplate } from "../../../shared/api";

type TemplateChoicesProps = {
  readonly templates: readonly PlayTemplate[];
  readonly onChoose: (template: PlayTemplate) => void;
};

const THUMBNAIL_WIDTH = 480;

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

// What an empty field offers: the playbook's templates, each as its picture and its title. It
// lies over the field without taking it: the field around it is drawn on as ever, and the first
// player placed takes the offer away.
export function TemplateChoices({ templates, onChoose }: TemplateChoicesProps) {
  return (
    <section className="template-choices" aria-label="Start from a template">
      <h3>Start from a template</h3>
      <ul className="template-choice-list">
        {templates.map((template) => (
          <li key={template.id}>
            <button type="button" className="template-choice" onClick={() => onChoose(template)}>
              <TemplateThumbnail template={template} />
              <span className="template-choice-title">
                {template.title.trim() === "" ? "Untitled template" : template.title}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted">or draw on the empty field</p>
    </section>
  );
}
