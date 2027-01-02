import { PLAY_TITLE_MAX_LENGTH } from "../../../shared/api";

type TitleFieldProps = {
  /** What the field is to a screen reader: "Play title". */
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly onChange: (title: string) => void;
  /**
   * The user is done with the field: they left it, or pressed Enter. For a title that is saved
   * when it is finished and not as it is typed.
   */
  readonly onCommit?: () => void;
  /** The user pressed Escape: the field goes back to what it held. */
  readonly onCancel?: () => void;
};

// The title of the open play or template. It is a field at all times rather than a text with a
// rename button, so that naming one is typing into its name. The field is as large as its text
// and no larger: as wide as the title, so the tags follow it, and on a second line where the
// title does not fit on one, so a long name is read whole on a phone. A field does neither by
// itself in every browser, so the box around it is sized by a copy of the text (`data-text`,
// `.play-title-box` in editor.css) and the field fills the box. A title is one line of text
// whatever number of lines it is shown on: Enter ends the typing and a pasted line break is a
// space.
export function TitleField({
  label,
  value,
  placeholder,
  onChange,
  onCommit,
  onCancel,
}: TitleFieldProps) {
  return (
    <span className="play-title-box" data-text={value === "" ? placeholder : value}>
      <textarea
        className="play-title"
        aria-label={label}
        rows={1}
        value={value}
        maxLength={PLAY_TITLE_MAX_LENGTH}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, " "))}
        onBlur={onCommit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (onCancel !== undefined && event.key === "Escape") onCancel();
        }}
      />
    </span>
  );
}
