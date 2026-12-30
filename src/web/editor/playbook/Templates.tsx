import type { PlayTemplate } from "../../../shared/api";
import { PlusIcon } from "../ui/icons";

type TemplatesProps = {
  readonly templates: readonly PlayTemplate[];
  readonly selectedTemplateId: string | null;
  readonly onSelect: (templateId: string) => void;
  /** A template is being added: a second click would add a second one. */
  readonly isAdding: boolean;
  readonly onAdd: () => void;
  /** A play is being added, from a template or not. */
  readonly isAddingPlay: boolean;
  readonly onNewPlay: (templateId: string) => void;
};

/** A title cleared in its field would leave the template without a name to open it by. */
export function titleOfTemplate(template: PlayTemplate): string {
  return template.title.trim() === "" ? "Untitled template" : template.title;
}

// The templates of the playbook, under its plays in the rail. A row is a title, which opens the
// template in the editor like a play, and the button that starts a play from it. The heading
// stays when there is no template yet: its button is where the first one is made.
export function Templates({
  templates,
  selectedTemplateId,
  onSelect,
  isAdding,
  onAdd,
  isAddingPlay,
  onNewPlay,
}: TemplatesProps) {
  return (
    <>
      <div className="play-rail-header template-rail-header">
        <h2>Templates</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Add template"
          title="Add"
          disabled={isAdding}
          onClick={onAdd}
        >
          <PlusIcon />
        </button>
      </div>
      {templates.length === 0 && <p className="muted play-rail-empty">No templates yet.</p>}
      <ul className="play-list template-list">
        {templates.map((template) => {
          const isSelected = template.id === selectedTemplateId;
          const title = titleOfTemplate(template);
          return (
            <li
              key={template.id}
              data-row-id={template.id}
              className={isSelected ? "play-item play-item-selected" : "play-item"}
            >
              <button
                type="button"
                className="play-item-title"
                aria-current={isSelected ? "true" : undefined}
                title={title}
                onClick={() => onSelect(template.id)}
              >
                <span className="play-item-text">{title}</span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`New play from ${title}`}
                title="New play"
                disabled={isAddingPlay}
                onClick={() => onNewPlay(template.id)}
              >
                <PlusIcon />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
