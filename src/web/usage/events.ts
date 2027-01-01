// What a page records about how it is used ("Usage records" in docs/design.md). The names and the
// values are read from the records by name, so one that changes here changes for whoever reads
// them: say so in the pull request.

// The controls that carry a name of their own: the ways on from the landing page, from the sample,
// and from a playbook that was handed on, where the place of a button or a link is the question.
// Every other control is known by its element and its classes.
export type Control =
  | "landing_top_sign_in"
  | "landing_hero_sample"
  | "landing_hero_sign_in"
  | "landing_closing_sample"
  | "landing_closing_sign_in"
  | "landing_video_play"
  | "landing_video_pause"
  | "sample_band_sign_in"
  | "sample_band_playbooks"
  | "made_with_view_link"
  | "made_with_pdf"
  | "made_with_play_link"
  | "play_page_home"
  | "play_page_start"
  | "play_page_sample";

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

/**
 * A step on the way from arriving to handing a playbook to a team. It says what kind of thing was
 * done, and at most how many plays it was done to: never a name, and never which playbook.
 */
export type Step =
  // The screen that asks a new account for its user ID came up, and was answered.
  | { readonly name: "sign_up_started" }
  | { readonly name: "sign_up"; readonly method: "google" }
  | { readonly name: "playbook_created"; readonly start: "empty" | "sample" | "copy" }
  | { readonly name: "play_created"; readonly start: "empty" | "template" | "copy" }
  // Once for a play or a template and the part of it, while the editor stays open.
  | {
      readonly name: "play_edited" | "template_edited";
      readonly part: "diagram" | "notes" | "title";
    }
  | { readonly name: "playbook_published"; readonly plays: number }
  | { readonly name: "view_link_created" }
  | { readonly name: "invite_link_created" }
  | { readonly name: "play_link_created" }
  | { readonly name: "link_copied"; readonly link: "view" | "invite" | "play" }
  // A play link was handed to a service to post, by its owner or from the play's page.
  | { readonly name: "play_link_shared"; readonly to: "x" | "line" }
  | { readonly name: "playbook_joined" }
  | { readonly name: "png_exported" }
  | { readonly name: "print_started" }
  | { readonly name: "account_deleted" }
  // What a view link showed to whoever opened it.
  | {
      readonly name: "view_shown";
      readonly state: "published" | "unpublished" | "locked" | "gone" | "failed";
    }
  // What a play link showed to whoever opened it.
  | { readonly name: "play_shown"; readonly state: "published" | "gone" | "failed" }
  | { readonly name: "view_unlocked" }
  | {
      readonly name: "view_unlock_refused";
      readonly reason: "wrong-password" | "too-many-attempts" | "gone" | "failed";
    }
  // A play of a published playbook was opened: the how-manieth of how many.
  | { readonly name: "play_opened"; readonly position: number; readonly plays: number };

export type UsageEvent =
  | Step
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
