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

// The top layer positions against the viewport, so the place under the trigger is written as
// viewport coordinates. `--popover-top` also caps the height in editor.css.
function placeUnder(trigger: HTMLElement, popover: HTMLElement, align: Align): void {
  const rect = trigger.getBoundingClientRect();
  popover.style.setProperty("--popover-top", `${rect.bottom + OFFSET_PX}px`);
  if (align === "end") {
    popover.style.left = "auto";
    popover.style.right = `${document.documentElement.clientWidth - rect.right}px`;
  } else {
    popover.style.right = "auto";
    popover.style.left = `${rect.left}px`;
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
        if (event.newState !== "open" || triggerRef.current === null) return;
        placeUnder(triggerRef.current, event.currentTarget, align);
      },
      onToggle: (event) => setIsOpen(event.newState === "open"),
    },
  };
}
