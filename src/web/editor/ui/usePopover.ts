import { type RefObject, type ToggleEvent, useEffect, useId, useRef, useState } from "react";

type Align = "start" | "end";

type UsePopoverOptions = {
  /** Which edge of the trigger the popover lines up with. */
  readonly align?: Align;
};

export type Popover = {
  readonly isOpen: boolean;
  readonly close: () => void;
  /** Spread on the button that opens the popover. */
  readonly triggerProps: {
    readonly ref: RefObject<HTMLButtonElement | null>;
    readonly popoverTarget: string;
    readonly "aria-expanded": boolean;
  };
  /** Spread on the element that is the popover. */
  readonly popoverProps: {
    readonly ref: RefObject<HTMLDivElement | null>;
    readonly id: string;
    readonly popover: "auto";
    readonly onBeforeToggle: (event: ToggleEvent<HTMLDivElement>) => void;
    readonly onToggle: (event: ToggleEvent<HTMLDivElement>) => void;
  };
};

// The gap between the trigger and the popover.
const OFFSET_PX = 4;

// The least room left between the popover and the side of the window.
const EDGE_PX = 8;

// The top layer positions against the viewport, so the place of the popover is written as
// viewport coordinates. Its place is under the trigger; `--popover-top` also caps the height in
// editor.css.
function place(trigger: HTMLElement, popover: HTMLElement, align: Align): void {
  const rect = trigger.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  popover.style.setProperty("--popover-top", `${rect.bottom + OFFSET_PX}px`);
  delete popover.dataset.opens;
  if (align === "end") {
    popover.style.left = "auto";
    popover.style.right = `${viewportWidth - rect.right}px`;
  } else {
    popover.style.right = "auto";
    popover.style.left = `${rect.left}px`;
  }

  // A closed popover has no size to go by, so the rest does nothing until it is open.
  const placed = popover.getBoundingClientRect();
  if (placed.width === 0) return;

  // On a phone the button can sit nearer the side than the popover is wide. The popover then
  // gives up the button's edge for the window's.
  if (placed.right > viewportWidth - EDGE_PX) {
    popover.style.left = "auto";
    popover.style.right = `${EDGE_PX}px`;
  } else if (placed.left < EDGE_PX) {
    popover.style.right = "auto";
    popover.style.left = `${EDGE_PX}px`;
  }

  // A button at the foot of the window (the account in the sidebar, the last row of a list) has
  // no room under it. The popover then opens over the button, when there is more room there,
  // and grows upward from it.
  const height = popover.scrollHeight + popover.offsetHeight - popover.clientHeight;
  const roomUnder = viewportHeight - rect.bottom - OFFSET_PX - EDGE_PX;
  const roomOver = rect.top - OFFSET_PX - EDGE_PX;
  if (height > roomUnder && roomOver > roomUnder) {
    popover.dataset.opens = "over";
    popover.style.setProperty("--popover-bottom", `${viewportHeight - rect.top + OFFSET_PX}px`);
  }
}

// A popover at the button that opens it: a menu, a picker, a short list. The browser's popover
// does the opening, the closing on a click outside or on Escape, and the focus going back to the
// button; it also draws in the top layer, so a scrolling list around the button cannot clip it.
// What is left to do here is the position.
export function usePopover({ align = "start" }: UsePopoverOptions = {}): Popover {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  // The page under an open popover can still move (a resize, a list scrolling under the pointer),
  // and the popover follows its button.
  useEffect(() => {
    if (!isOpen) return;
    const follow = () => {
      if (triggerRef.current === null || popoverRef.current === null) return;
      place(triggerRef.current, popoverRef.current, align);
    };
    // What the popover holds can change once it is open (the account menu's contact row), and
    // with it the room the popover needs.
    follow();
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", follow, true);
    return () => {
      window.removeEventListener("resize", follow);
      window.removeEventListener("scroll", follow, true);
    };
  }, [isOpen, align]);

  return {
    isOpen,
    close: () => popoverRef.current?.hidePopover(),
    triggerProps: { ref: triggerRef, popoverTarget: id, "aria-expanded": isOpen },
    popoverProps: {
      ref: popoverRef,
      id,
      popover: "auto",
      onBeforeToggle: (event) => {
        const trigger = triggerRef.current;
        if (event.newState !== "open" || trigger === null) return;
        const popover = event.currentTarget;
        place(trigger, popover, align);
        // Its width is known once it is open, which is before the browser draws it.
        requestAnimationFrame(() => place(trigger, popover, align));
      },
      onToggle: (event) => setIsOpen(event.newState === "open"),
    },
  };
}
