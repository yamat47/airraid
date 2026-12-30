import type { ReactNode } from "react";
import type { AdminViewLinkState } from "../../../shared/admin";
import type { TagColor } from "../../../shared/tags";

// The state of a link or of publishing as a mark in the highlighter of the tags (tags.css), so
// that a column of a list is read down by color. The word stays, since the color alone says
// nothing to someone who cannot tell green from gray.
type State = "on" | "guarded" | "off";

const STATE_COLORS: Readonly<Record<State, TagColor>> = {
  on: "green",
  guarded: "blue",
  off: "gray",
};

function StateMark({ state, children }: { readonly state: State; readonly children: ReactNode }) {
  return (
    <span className="tag" data-tag-color={STATE_COLORS[state]}>
      {children}
    </span>
  );
}

const VIEW_LINK_MARKS: Readonly<
  Record<AdminViewLinkState, { readonly state: State; readonly label: string }>
> = {
  off: { state: "off", label: "Off" },
  open: { state: "on", label: "On" },
  password: { state: "guarded", label: "On, with a password" },
};

export function ViewLinkMark({ viewLink }: { readonly viewLink: AdminViewLinkState }) {
  const { state, label } = VIEW_LINK_MARKS[viewLink];
  return <StateMark state={state}>{label}</StateMark>;
}

export function InviteLinkMark({ isOn }: { readonly isOn: boolean }) {
  return <StateMark state={isOn ? "on" : "off"}>{isOn ? "On" : "Off"}</StateMark>;
}

/** `format` writes the time of the last publish, as a day in a list and with the hour on a page. */
export function PublishedMark({
  at,
  format,
}: {
  readonly at: number | null;
  readonly format: (at: number) => string;
}) {
  if (at === null) return <StateMark state="off">Not published</StateMark>;
  return (
    <span className="admin-state-with-time">
      <StateMark state="on">Published</StateMark>
      <span className="muted">{format(at)}</span>
    </span>
  );
}
