import { useState } from "react";
import { PLAYBOOK_TITLE_MAX_LENGTH } from "../../../shared/api";
import { RenameField, RenameIcon } from "./RenameField";

type PlaybookTitleProps = {
  readonly title: string;
  readonly canRename: boolean;
  readonly onRename: (title: string) => void;
};

// The playbook's title in the editor toolbar. The owner renames it in place, the way a play is
// renamed in the rail; a blank title or the same one changes nothing.
export function PlaybookTitle({ title, canRename, onRename }: PlaybookTitleProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  // Whether the rename button takes the focus back when the field closes on Enter or Escape.
  const [shouldRefocus, setShouldRefocus] = useState(false);

  const commit = (typed: string, via: "key" | "blur") => {
    setIsRenaming(false);
    setShouldRefocus(via === "key");
    const next = typed.trim();
    if (next !== "" && next !== title) onRename(next);
  };

  if (isRenaming) {
    return (
      <div className="editor-heading">
        <RenameField
          className="editor-title-rename"
          label="Playbook title"
          value={title}
          maxLength={PLAYBOOK_TITLE_MAX_LENGTH}
          onCommit={commit}
        />
      </div>
    );
  }

  return (
    <div className="editor-heading">
      <h1 className="editor-title">{title}</h1>
      {canRename && (
        <button
          type="button"
          className="icon-button"
          // biome-ignore lint/a11y/noAutofocus: the button takes back the focus its rename field held
          autoFocus={shouldRefocus}
          aria-label="Rename the playbook"
          title="Rename"
          onClick={() => setIsRenaming(true)}
        >
          <RenameIcon />
        </button>
      )}
    </div>
  );
}
