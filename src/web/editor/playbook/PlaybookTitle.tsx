import { useState } from "react";
import { PLAYBOOK_TITLE_MAX_LENGTH } from "../../../shared/api";
import { RenameField } from "./RenameField";

type PlaybookTitleProps = {
  readonly title: string;
  readonly canRename: boolean;
  /** Opens with the title already a field: a playbook that was just created has yet to be named. */
  readonly startsRenaming?: boolean;
  readonly onRename: (title: string) => void;
};

// The playbook's title in the header. The owner renames it by clicking it; a blank title or the
// same one changes nothing.
export function PlaybookTitle({
  title,
  canRename,
  startsRenaming = false,
  onRename,
}: PlaybookTitleProps) {
  const [isRenaming, setIsRenaming] = useState(startsRenaming && canRename);
  // Whether the title takes the focus back when the field closes on Enter or Escape.
  const [shouldRefocus, setShouldRefocus] = useState(false);

  const commit = (typed: string, via: "key" | "blur") => {
    setIsRenaming(false);
    setShouldRefocus(via === "key");
    const next = typed.trim();
    if (next !== "" && next !== title) onRename(next);
  };

  if (isRenaming) {
    return (
      <RenameField
        className="header-title-rename"
        label="Playbook title"
        value={title}
        maxLength={PLAYBOOK_TITLE_MAX_LENGTH}
        onCommit={commit}
      />
    );
  }
  if (!canRename) return <h1 className="header-title">{title}</h1>;

  return (
    <h1 className="header-title">
      <button
        type="button"
        className="header-title-button"
        // biome-ignore lint/a11y/noAutofocus: the title takes back the focus its rename field held
        autoFocus={shouldRefocus}
        title="Rename"
        onClick={() => setIsRenaming(true)}
      >
        {title}
      </button>
    </h1>
  );
}
