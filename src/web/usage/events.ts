// What a page records about how it is used ("Usage records" in docs/design.md). The names and the
// values are read from the records by name, so one that changes here changes for whoever reads
// them: say so in the pull request.

// The controls that carry a name of their own: the ways on from the landing page and from the
// sample, where the place of a button on the page is the question. Every other control is known
// by its element and its classes.
export type Control =
  | "landing_top_sign_in"
  | "landing_hero_sample"
  | "landing_hero_sign_in"
  | "landing_closing_sample"
  | "landing_closing_sign_in"
  | "landing_video_play"
  | "landing_video_pause"
  | "sample_band_sign_in"
  | "sample_band_playbooks";

/** The parts of the landing page, in the order a visitor scrolls through them. */
export const SECTIONS = [
  "hero",
  "drawing",
  "publishing",
  "reading",
  "also",
  "questions",
  "closing",
] as const;

export type Section = (typeof SECTIONS)[number];

/**
 * Where a click landed, in words the page's source holds and nothing a user wrote: the control's
 * name where it has one, the element, its classes, the region of the page around it, and for a
 * link the screen it goes to.
 */
export type ClickTarget = {
  readonly control: string;
  readonly element: string;
  readonly classes: string;
  readonly area: string;
  readonly destination: string;
};

export type UsageEvent =
  | ({ readonly name: "control_click" } & ClickTarget)
  // Clicks that came faster than anyone reads what the first one did.
  | ({ readonly name: "rage_click" } & ClickTarget)
  // A click on something that is no control, after which the page did nothing.
  | ({ readonly name: "dead_click" } & ClickTarget)
  // The page said that something failed.
  | { readonly name: "failure_shown"; readonly classes: string; readonly area: string }
  | { readonly name: "section_view"; readonly section: Section };

/** The attribute that gives a control its name in the records. Spread it onto the element. */
export function named(control: Control): { readonly "data-usage": Control } {
  return { "data-usage": control };
}

/** The attribute that marks a part of the landing page. Spread it onto the element. */
export function section(name: Section): { readonly "data-usage-section": Section } {
  return { "data-usage-section": name };
}
