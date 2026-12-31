type NotesProps = {
  readonly text: string;
  readonly className: string;
};

// The start of a line that says who the line is for, "QB:" or "H and Y:". It is short, so a
// sentence that happens to hold a colon is not one, and neither is a time ("7:30") or an address.
const LABEL = /^(?!\d+[:：]\d)([^\s:：][^:：]{0,15}[:：])(?!\/\/)/;

function splitLabel(line: string): readonly [label: string, rest: string] {
  const label = LABEL.exec(line)?.[1] ?? "";
  return [label, line.slice(label.length)];
}

// The note of a play as a reader gets it, on the screen and on paper. An empty line starts a new
// paragraph and a single line break stays a break inside one, so a user spaces the assignments of
// each position apart by leaving a line. The label a line starts with is set heavy, so a reader
// finds the line that is theirs. A line is a block of its own, so that a note that runs on to the
// next printed page is divided between two lines and not inside one (published.css).
export function Notes({ text, className }: NotesProps) {
  const paragraphs = text
    .trim()
    .split(/\n(?:[^\S\n]*\n)+/)
    .map((paragraph) => paragraph.split("\n"));

  return (
    <div className={`notes ${className}`}>
      {paragraphs.map((lines, paragraphIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a paragraph has no identity but its place in the note
        <p key={paragraphIndex}>
          {lines.map((line, lineIndex) => {
            const [label, rest] = splitLabel(line);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: a line has no identity but its place in the paragraph
              <span key={lineIndex} className="notes-line">
                {label !== "" && <strong>{label}</strong>}
                {rest}
              </span>
            );
          })}
        </p>
      ))}
    </div>
  );
}
