import { PLAY_TITLE_MAX_LENGTH } from "../../../shared/api";

type TitleFieldProps = {
  /** What the field is to a screen reader: "Play title". */
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly onChange: (title: string) => void;
};

// How many columns the title needs, for browsers that do not size a field to its content
// (field-sizing in editor.css). A character outside Latin-1, a kana or a kanji, takes about two.
function titleColumns(title: string): number {
  let columns = 0;
  for (const character of title) columns += character > "\u00ff" ? 2 : 1;
  return Math.max(columns, 12);
}

// The title of the open play or template. It is a field at all times rather than a text with a
// rename button, so that naming one is typing into its name.
export function TitleField({ label, value, placeholder, onChange }: TitleFieldProps) {
  return (
    <input
      className="play-title"
      aria-label={label}
      value={value}
      size={titleColumns(value)}
      maxLength={PLAY_TITLE_MAX_LENGTH}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
