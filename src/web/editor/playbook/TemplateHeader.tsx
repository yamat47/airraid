import type { PlayTemplate } from "../../../shared/api";
import { PlusIcon, TrashIcon } from "../ui/icons";
import { TitleField } from "./TitleField";
import type { TemplateChanges } from "./useSaver";

type TemplateHeaderProps = {
  readonly template: PlayTemplate;
  readonly onChange: (templateId: string, changes: TemplateChanges) => void;
  /** A play is being added: a second click would add a second one. */
  readonly isAddingPlay: boolean;
  readonly onNewPlay: (templateId: string) => void;
  readonly onDelete: (templateId: string) => void;
};

// The open template, above its diagram: the word that tells it from a play, its title, typed in
// place like a play's, and what can be done with it. Nothing of a template is published, so it
// has no tags to be found by, no switch that hides it, and no notes for the viewers.
export function TemplateHeader({
  template,
  onChange,
  isAddingPlay,
  onNewPlay,
  onDelete,
}: TemplateHeaderProps) {
  return (
    <div className="play-header">
      <div className="play-head-name">
        <span className="play-kind">Template</span>
        <TitleField
          label="Template title"
          value={template.title}
          placeholder="Untitled template"
          onChange={(title) => onChange(template.id, { title })}
        />
      </div>
      <div className="play-actions template-actions">
        <button
          type="button"
          className="button button-small"
          disabled={isAddingPlay}
          onClick={() => onNewPlay(template.id)}
        >
          <PlusIcon />
          New play
        </button>
        <button
          type="button"
          className="icon-button icon-button-danger"
          aria-label="Delete template"
          title="Delete"
          onClick={() => onDelete(template.id)}
        >
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}
