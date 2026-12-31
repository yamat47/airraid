import type { ReactNode } from "react";
import type { PublishedLinks } from "./types";

type PageLinkProps = {
  readonly href: string;
  readonly className: string;
  readonly links: PublishedLinks;
  readonly children: ReactNode;
};

// A link to another page of the published playbook: the print layout, or the way back from it.
// The browser follows it, unless the page has its own way to go there (`links.follow`).
export function PageLink({ href, className, links, children }: PageLinkProps) {
  const { follow } = links;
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
