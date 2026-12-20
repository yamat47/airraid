import { PLAY_TITLE_MAX_LENGTH, type Play, type Tag } from "../../../shared/api";
import { TagChip } from "../../tags/TagChip";
import { EyeIcon, EyeOffIcon, TrashIcon } from "../ui/icons";
import { type TagActions, TagPicker } from "./TagPicker";
import type { PlayChanges } from "./usePlaySaver";

type PlayHeaderProps = {
  readonly play: Play;
  /** The playbook's tags, and the ones this play carries. */
  readonly tags: readonly Tag[];
  readonly tagIds: readonly string[];
  readonly onChange: (playId: string, changes: PlayChanges) => void;
  readonly onTagsChange: (playId: string, tagIds: readonly string[]) => void;
  readonly tagActions: TagActions;
  readonly onHiddenChange: (playId: string, hidden: boolean) => void;
  readonly onDelete: (playId: string) => void;
};

// How many columns the title needs, for browsers that do not size a field to its content
// (field-sizing in editor.css). A character outside Latin-1, a kana or a kanji, takes about two.
function titleColumns(title: string): number {
  let columns = 0;
  for (const character of title) columns += character > "\u00ff" ? 2 : 1;
  return Math.max(columns, 12);
}

// The open play, above its diagram: the title, typed in place, its tags, and what can be done to
// the play. The title is a field at all times rather than a text with a rename button, so that
// naming a play is typing into its name.
export function PlayHeader({
  play,
  tags,
  tagIds,
  onChange,
  onTagsChange,
  tagActions,
  onHiddenChange,
  onDelete,
}: PlayHeaderProps) {
  const carried = tags.filter((tag) => tagIds.includes(tag.id));

  return (
    <div className="play-header">
      <input
        className="play-title"
        aria-label="Play title"
        value={play.title}
        size={titleColumns(play.title)}
        maxLength={PLAY_TITLE_MAX_LENGTH}
        placeholder="Untitled play"
        onChange={(event) => onChange(play.id, { title: event.target.value })}
      />
      <ul className="tag-list play-tags" aria-label="Tags of the play">
        {carried.map((tag) => (
          <li key={tag.id}>
            <TagChip tag={tag} />
          </li>
        ))}
      </ul>
      <TagPicker
        tags={tags}
        tagIds={tagIds}
        onChange={(next) => onTagsChange(play.id, next)}
        {...tagActions}
      />
      <div className="play-actions">
        {play.hidden && <span className="play-hidden-note">Hidden from players</span>}
        <button
          type="button"
          className="icon-button"
          aria-label="Hidden"
          aria-pressed={play.hidden}
          title={
            play.hidden
              ? "Hidden: left out of what is published and printed"
              : "Hide from what is published and printed"
          }
          onClick={() => onHiddenChange(play.id, !play.hidden)}
        >
          {play.hidden ? <EyeOffIcon /> : <EyeIcon />}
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
    </div>
  );
}
