import type { ReactNode } from "react";
import type { PublishedLinks } from "./types";

type PageLinkProps = {
  readonly href: string;
  readonly className: string;
  /** The page's own way to an address of its own (`PublishedLinks`). Left out, the browser follows the link. */
  readonly follow: PublishedLinks["follow"];
  readonly children: ReactNode;
};

// A link to another page of a playbook: the print layout, and the way back from it.
export function PageLink({ href, className, follow, children }: PageLinkProps) {
  return (
    <a
      className={className}
      href={href}
      onClick={(event) => {
        // A click with a modifier asks the browser for a new tab or window, which the link's own
        // address gives it.
        if (follow === undefined) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        follow(href);
      }}
    >
      {children}
    </a>
  );
}
