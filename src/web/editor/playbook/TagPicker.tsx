import { type KeyboardEvent, useState } from "react";
import { TAG_NAME_MAX_LENGTH, type Tag } from "../../../shared/api";
import { TAG_COLORS, type TagColor } from "../../../shared/tags";
import { TagSquare } from "../../tags/TagChip";
import { PencilIcon, TagIcon, TrashIcon } from "../ui/icons";
import { usePopover } from "../ui/usePopover";

export type TagActions = {
  /** Makes a tag in the playbook and answers it, or null when it could not be made. */
  readonly onCreate: (name: string, color: TagColor) => Promise<Tag | null>;
  readonly onUpdate: (tagId: string, changes: { name?: string; color?: TagColor }) => void;
  readonly onDelete: (tag: Tag) => void;
};

type TagPickerProps = TagActions & {
  /** The playbook's tags. */
  readonly tags: readonly Tag[];
  /** The tags the play carries. */
  readonly tagIds: readonly string[];
  readonly onChange: (tagIds: readonly string[]) => void;
};

// The button on a play that opens its tags: which of the playbook's tags the play carries, and the
// tags themselves, which are made, renamed, recolored, and deleted here, where they are used.
export function TagPicker(props: TagPickerProps) {
  const popover = usePopover();

  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label="Tags"
        title="Tags"
        {...popover.triggerProps}
      >
        <TagIcon />
      </button>
      <div className="popover tag-picker" {...popover.popoverProps}>
        {/* Mounted while open only, so every opening starts from an empty search. */}
        {popover.isOpen && <TagPickerList {...props} />}
      </div>
    </>
  );
}

// The color a new tag gets: the first one no tag has yet, so the first eight tags differ.
function nextColor(tags: readonly Tag[]): TagColor {
  const used = new Set(tags.map((tag) => tag.color));
  return (
    TAG_COLORS.find((color) => !used.has(color)) ??
    TAG_COLORS[tags.length % TAG_COLORS.length] ??
    "gray"
  );
}

function TagPickerList({ tags, tagIds, onChange, onCreate, onUpdate, onDelete }: TagPickerProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const wanted = query.trim();
  const matches = tags.filter((tag) => tag.name.toLowerCase().includes(wanted.toLowerCase()));
  const hasExactMatch = tags.some((tag) => tag.name.toLowerCase() === wanted.toLowerCase());
  const canCreate = wanted !== "" && !hasExactMatch;

  const toggle = (tagId: string) => {
    onChange(tagIds.includes(tagId) ? tagIds.filter((id) => id !== tagId) : [...tagIds, tagId]);
  };

  // A new tag is made for this play: it goes on the play at once.
  const create = async () => {
    if (!canCreate || isCreating) return;
    setIsCreating(true);
    const tag = await onCreate(wanted, nextColor(tags));
    setIsCreating(false);
    if (tag === null) return;
    setQuery("");
    onChange([...tagIds, tag.id]);
  };

  // Enter makes the tag that was typed. The keys that end an input method's conversion are left
  // to it, as in RenameField.
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    void create();
  };

  return (
    <>
      <input
        // biome-ignore lint/a11y/noAutofocus: typing a tag's name is what the popover was opened for
        autoFocus
        className="tag-picker-search"
        aria-label="Find or create a tag"
        placeholder="Find or create a tag"
        value={query}
        maxLength={TAG_NAME_MAX_LENGTH}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <ul className="tag-picker-list">
        {matches.map((tag) =>
          tag.id === editingId ? (
            <li key={tag.id}>
              <TagEditor
                tag={tag}
                onUpdate={onUpdate}
                onDelete={onDelete}
                onDone={() => setEditingId(null)}
              />
            </li>
          ) : (
            <li key={tag.id} className="tag-picker-item">
              <label className="tag-picker-choice">
                <input
                  type="checkbox"
                  checked={tagIds.includes(tag.id)}
                  onChange={() => toggle(tag.id)}
                />
                <TagSquare color={tag.color} />
                <span className="tag-picker-name">{tag.name}</span>
              </label>
              <button
                type="button"
                className="icon-button"
                aria-label={`Edit the tag ${tag.name}`}
                title="Edit"
                onClick={() => setEditingId(tag.id)}
              >
                <PencilIcon />
              </button>
            </li>
          ),
        )}
      </ul>
      {tags.length === 0 && wanted === "" && (
        <p className="tag-picker-note muted">
          No tags yet. Type a name, such as a formation or a situation, and press Enter.
        </p>
      )}
      {canCreate && (
        <button
          type="button"
          className="tag-picker-create"
          disabled={isCreating}
          onClick={() => void create()}
        >
          Create "{wanted}"
        </button>
      )}
    </>
  );
}

type TagColorsProps = {
  readonly chosen: TagColor;
  readonly onChoose: (color: TagColor) => void;
};

// The eight colors a tag can have, the one it has pressed.
export function TagColors({ chosen, onChoose }: TagColorsProps) {
  return (
    <fieldset className="tag-colors">
      <legend className="visually-hidden">Color</legend>
      {TAG_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          className="tag-color"
          data-tag-color={color}
          aria-label={color}
          aria-pressed={color === chosen}
          title={color}
          onClick={() => onChoose(color)}
        />
      ))}
    </fieldset>
  );
}

type TagEditorProps = Pick<TagActions, "onUpdate" | "onDelete"> & {
  readonly tag: Tag;
  readonly onDone: () => void;
};

// One tag opened for a change: its name, its color, and deleting it.
function TagEditor({ tag, onUpdate, onDelete, onDone }: TagEditorProps) {
  const [name, setName] = useState(tag.name);

  const commitName = () => {
    const next = name.trim();
    if (next !== "" && next !== tag.name) onUpdate(tag.id, { name: next });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitName();
    onDone();
  };

  return (
    <div className="tag-editor">
      <input
        // biome-ignore lint/a11y/noAutofocus: the field replaces the row the user chose to edit
        autoFocus
        className="tag-picker-search"
        aria-label="Tag name"
        value={name}
        maxLength={TAG_NAME_MAX_LENGTH}
        onChange={(event) => setName(event.target.value)}
        onBlur={commitName}
        onKeyDown={handleKeyDown}
      />
      <TagColors chosen={tag.color} onChoose={(color) => onUpdate(tag.id, { color })} />
      <div className="tag-editor-actions">
        <button
          type="button"
          className="icon-button icon-button-danger"
          aria-label={`Delete the tag ${tag.name}`}
          title="Delete the tag"
          onClick={() => onDelete(tag)}
        >
          <TrashIcon />
        </button>
        <button type="button" className="button button-tiny" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}
