import type { ReactNode } from "react";
import type { Play, Tag } from "../../../shared/api";
import { DownloadIcon, LinkIcon } from "../../published/icons";
import { TagChip } from "../../tags/TagChip";
import { CopyIcon, EyeIcon, EyeOffIcon, TemplateIcon, TrashIcon } from "../ui/icons";
import { type TagActions, TagPicker } from "./TagPicker";
import { TitleField } from "./TitleField";
import type { PlayChanges } from "./useSaver";

type PlayHeaderProps = {
  readonly play: Play;
  /** The number the play has among the plays that are published: none for a hidden play. */
  readonly number: number | null;
  /** The playbook's tags, and the ones this play carries. */
  readonly tags: readonly Tag[];
  readonly tagIds: readonly string[];
  readonly onChange: (playId: string, changes: PlayChanges) => void;
  readonly onTagsChange: (playId: string, tagIds: readonly string[]) => void;
  readonly tagActions: TagActions;
  readonly onHiddenChange: (playId: string, hidden: boolean) => void;
  /** A play is being added: a second click would add a second copy. */
  readonly isAddingPlay: boolean;
  readonly onDuplicate: (playId: string) => void;
  /** A template is being added, by this button or from the list. */
  readonly isAddingTemplate: boolean;
  readonly onSaveAsTemplate: (playId: string) => void;
  readonly onDelete: (playId: string) => void;
  readonly modeSwitch: ReactNode;
  readonly mode: "view" | "edit";
};

// The open play, above its diagram: its name, typed in place, and its tags, then the bar of what
// is under it, with the switch between View and Edit of the play and what can be done to the play.
// The name stands over the switch because it is the play's own, whichever way the play is open.
export function PlayHeader({
  play,
  number,
  tags,
  tagIds,
  onChange,
  onTagsChange,
  tagActions,
  onHiddenChange,
  isAddingPlay,
  onDuplicate,
  isAddingTemplate,
  onSaveAsTemplate,
  onDelete,
  modeSwitch,
  mode,
}: PlayHeaderProps) {
  const carried = tags.filter((tag) => tagIds.includes(tag.id));

  return (
    <>
      <div className="play-header">
        <div className="play-head-name">
          {number !== null && <span className="play-head-number">{number}</span>}
          <TitleField
            label="Play title"
            value={play.title}
            placeholder="Untitled play"
            onChange={(title) => onChange(play.id, { title })}
          />
        </div>
        <ul className="tag-list play-tags" aria-label="Play tags">
          {carried.map((tag) => (
            <li key={tag.id}>
              <TagChip tag={tag} />
            </li>
          ))}
        </ul>
        {mode === "edit" && (
          <TagPicker
            tags={tags}
            tagIds={tagIds}
            onChange={(next) => onTagsChange(play.id, next)}
            {...tagActions}
          />
        )}
        {play.hidden && <span className="play-hidden-note">Hidden from viewers</span>}
      </div>
      <div className="play-detail-bar">
        {modeSwitch}
        {mode === "view" ? (
          <span className="play-bar-actions">
            <button type="button" className="play-bar-action">
              <LinkIcon />
              Play link
            </button>
            <button type="button" className="play-bar-action">
              <DownloadIcon />
              PNG
            </button>
          </span>
        ) : (
          <div className="play-actions">
            <button
              type="button"
              className="icon-button"
              aria-label="Hidden"
              aria-pressed={play.hidden}
              title={play.hidden ? "Show to viewers" : "Hide from viewers"}
              onClick={() => onHiddenChange(play.id, !play.hidden)}
            >
              {play.hidden ? <EyeOffIcon /> : <EyeIcon />}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Duplicate play"
              title="Duplicate"
              disabled={isAddingPlay}
              onClick={() => onDuplicate(play.id)}
            >
              <CopyIcon />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Save as template"
              title="Save as template"
              disabled={isAddingTemplate}
              onClick={() => onSaveAsTemplate(play.id)}
            >
              <TemplateIcon />
            </button>
            <button
              type="button"
              className="icon-button icon-button-danger"
              aria-label="Delete play"
              title="Delete"
              onClick={() => onDelete(play.id)}
            >
              <TrashIcon />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
