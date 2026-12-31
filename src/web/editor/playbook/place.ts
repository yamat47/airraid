import { createContext, type ReactNode, use } from "react";
import { useParams } from "react-router";
import type { Place } from "../../../shared/roles";

/**
 * Where the pages of a playbook stand (View, Edit, the print layout): what their addresses are,
 * and what the place has around a playbook. The pages are the same wherever they stand. In the
 * service they are under /playbooks/<id>, behind the sign-in, which is what the context holds
 * when nothing provides another. The sample provides its own (src/web/sample/).
 */
export type PlaybookPlace = {
  /** What can be done here at all, whatever the role (`isOpenIn` in src/shared/roles.ts). */
  readonly kind: Place;
  /** The one playbook the place holds, where the address names none. */
  readonly playbookId: string | null;
  readonly viewPath: (playbookId: string) => string;
  readonly editPath: (playbookId: string) => string;
  readonly printPath: (playbookId: string) => string;
  /**
   * Whether someone is signed in: the header then leads to their playbooks and their account, and
   * a screen names who did what. Where nobody is, the header leads to the home page.
   */
  readonly isSignedIn: boolean;
  /**
   * Whether a phone is offered Edit. Edit takes a mouse (docs/design.md, "The look"). A member
   * gets it on a phone all the same, for the fix that cannot wait; a visitor is not sent to a
   * screen that does not fit theirs.
   */
  readonly offersEditOnPhone: boolean;
  /** What the place says under the header of every page (`Band`), if anything. */
  readonly band: ReactNode;
};

const SERVICE_PLACE: PlaybookPlace = {
  kind: "service",
  playbookId: null,
  viewPath: (playbookId) => `/playbooks/${playbookId}`,
  editPath: (playbookId) => `/playbooks/${playbookId}/edit`,
  printPath: (playbookId) => `/playbooks/${playbookId}/print`,
  isSignedIn: true,
  offersEditOnPhone: true,
  band: null,
};

export const PlaybookPlaceContext = createContext<PlaybookPlace>(SERVICE_PLACE);

export function usePlaybookPlace(): PlaybookPlace {
  return use(PlaybookPlaceContext);
}

/** The playbook the page is about: the place's own, or the one the address names. */
export function useOpenPlaybookId(): string {
  const place = usePlaybookPlace();
  const { id } = useParams();
  return place.playbookId ?? id ?? "";
}
