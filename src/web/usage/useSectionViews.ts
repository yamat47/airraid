import { type RefObject, useEffect } from "react";
import { SECTIONS, type Section } from "./events";
import { recordUsage } from "./usage";

function sectionOf(element: Element): Section | null {
  const name = element.getAttribute("data-usage-section");
  return SECTIONS.find((section) => section === name) ?? null;
}

/**
 * Records each part of a page the first time it is read: the elements under `pageRef` that are
 * marked as a section (`section` in events.ts), as each crosses the middle of the window. A part
 * taller than the window never fills a share of it that a threshold could name.
 */
export function useSectionViews(pageRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const page = pageRef.current;
    if (page === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          const section = sectionOf(entry.target);
          if (section !== null) recordUsage({ name: "section_view", section });
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const element of page.querySelectorAll("[data-usage-section]")) observer.observe(element);
    return () => observer.disconnect();
  }, [pageRef]);
}
