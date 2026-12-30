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

// The gap between the trigger and the popover under it.
const OFFSET_PX = 4;

// The least room left between the popover and the side of the window.
const EDGE_PX = 8;

// The top layer positions against the viewport, so the place under the trigger is written as
// viewport coordinates. `--popover-top` also caps the height in editor.css.
function placeUnder(trigger: HTMLElement, popover: HTMLElement, align: Align): void {
  const rect = trigger.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  popover.style.setProperty("--popover-top", `${rect.bottom + OFFSET_PX}px`);
  if (align === "end") {
    popover.style.left = "auto";
    popover.style.right = `${viewportWidth - rect.right}px`;
  } else {
    popover.style.right = "auto";
    popover.style.left = `${rect.left}px`;
  }

  // On a phone the button can sit nearer the side than the popover is wide. The popover then
  // gives up the button's edge for the window's. A closed popover has no width to go by, so this
  // does nothing until it is open.
  const placed = popover.getBoundingClientRect();
  if (placed.width === 0) return;
  if (placed.right > viewportWidth - EDGE_PX) {
    popover.style.left = "auto";
    popover.style.right = `${EDGE_PX}px`;
  } else if (placed.left < EDGE_PX) {
    popover.style.right = "auto";
    popover.style.left = `${EDGE_PX}px`;
  }
}

// A popover under the button that opens it: a menu, a picker, a short list. The browser's popover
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
      placeUnder(triggerRef.current, popoverRef.current, align);
    };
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
        placeUnder(trigger, popover, align);
        // Its width is known once it is open, which is before the browser draws it.
        requestAnimationFrame(() => placeUnder(trigger, popover, align));
      },
      onToggle: (event) => setIsOpen(event.newState === "open"),
    },
  };
}
