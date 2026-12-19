import { type KeyboardEvent, useRef, useState } from "react";

type RenameFieldProps = {
  readonly value: string;
  /** The accessible name of the field, since it stands in place of the text it renames. */
  readonly label: string;
  readonly className: string;
  readonly maxLength?: number;
  /** Called once, with the typed text on Enter or on leaving the field, or with `value` on Escape. */
  readonly onCommit: (value: string) => void;
};

// A title edited in place. Enter and leaving the field commit; Escape keeps the old text. Only the
// first of them counts: some browsers fire blur when the field is removed after Enter or Escape,
// and that blur must not send the typed text after Escape dropped it.
export function RenameField({ value, label, className, maxLength, onCommit }: RenameFieldProps) {
  const [text, setText] = useState(value);
  const isCommittedRef = useRef(false);

  const commit = (next: string) => {
    if (isCommittedRef.current) return;
    isCommittedRef.current = true;
    onCommit(next);
  };

  // The Enter that confirms a kana-to-kanji conversion and the Escape that cancels one belong to
  // the input method, not to the field. Chrome and Firefox mark them with isComposing; Safari sends
  // the confirming Enter after the composition has ended, and only its keyCode 229 tells it apart.
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") commit(text);
    if (event.key === "Escape") commit(value);
  };

  return (
    <input
      // biome-ignore lint/a11y/noAutofocus: the field replaces the title the user just chose to rename
      autoFocus
      className={className}
      aria-label={label}
      value={text}
      maxLength={maxLength}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => commit(text)}
      onKeyDown={handleKeyDown}
      onFocus={(event) => event.target.select()}
    />
  );
}

export function RenameIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M11.5 2.5l2 2L5 13H3v-2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
