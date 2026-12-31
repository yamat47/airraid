import type { ReactNode } from "react";

type BandProps = {
  /** Whether the band only tells ("info") or tells that something is not as usual ("warn"). */
  readonly tone: "info" | "warn";
  /** What the page says, in a sentence. */
  readonly children: ReactNode;
  /** The one thing to do about it, if there is one: a bare button or link, which the band styles. */
  readonly action?: ReactNode;
};

// A band across the page, under its header: something that holds for the whole page for as long as
// it shows, and that whoever is on the page should know before they go on. The sample says there
// that it is a sample.
export function Band({ tone, children, action }: BandProps) {
  return (
    <aside className={`band band-${tone}`} aria-label="Notice">
      <svg
        className="band-mark"
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {tone === "info" ? (
          <>
            <circle cx="8" cy="8" r="6.25" />
            <path d="M8 7.5v3.25M8 5.25v.01" />
          </>
        ) : (
          <>
            <path d="M8 2.25 14.25 13.25H1.75z" />
            <path d="M8 6.5v3M8 11.5v.01" />
          </>
        )}
      </svg>
      <p>{children}</p>
      {action !== undefined && <span className="band-action">{action}</span>}
    </aside>
  );
}
