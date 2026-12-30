import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

type UseDragReorderOptions = {
  /** The ids in their current order. */
  readonly ids: readonly string[];
  /** Called once per finished move with every id in the new order. */
  readonly onReorder: (ids: readonly string[]) => void;
};

type DragReorder = {
  /** Put on the list element; its children are the rows, one per id, in `order`. */
  readonly listRef: RefObject<HTMLOListElement | null>;
  /** The order to render: the ids as given, or the order under the pointer while a row is dragged. */
  readonly order: readonly string[];
  readonly draggingId: string | null;
  /** What the last move by keyboard did, for a live region. */
  readonly announcement: string;
  /** Spread on the handle of the row `id`; `label` names the row in the announcement. */
  readonly handleProps: (
    id: string,
    label: string,
  ) => {
    readonly ref: (element: HTMLButtonElement | null) => () => void;
    readonly onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
    readonly onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
  };
};

// How close to the top or the bottom of the list the pointer starts scrolling it, and by how much.
const SCROLL_EDGE_PX = 28;
const SCROLL_STEP_PX = 14;

function move(ids: readonly string[], id: string, toIndex: number): string[] {
  const next = ids.filter((other) => other !== id);
  next.splice(toIndex, 0, id);
  return next;
}

function isSameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

// Reordering a vertical list by its handles. A press on a handle starts the drag, the row follows
// the pointer by taking the place it is over, and the release reports the new order once. The
// arrow keys on a focused handle move the row one place at a time, so the order can be changed
// without a pointer.
export function useDragReorder({ ids, onReorder }: UseDragReorderOptions): DragReorder {
  const listRef = useRef<HTMLOListElement>(null);
  const handlesRef = useRef(new Map<string, HTMLButtonElement>());
  // The handle to focus again after a move by keyboard: React moves the row in the document, and a
  // moved element loses the focus.
  const refocusIdRef = useRef<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; order: readonly string[] } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const order = drag?.order ?? ids;

  // Where the dragged row belongs for a pointer at this height: after every other row whose middle
  // is above the pointer. Read from the rows as they are drawn now, so a list that scrolled or
  // rows that already made room are taken into account.
  const indexUnder = (clientY: number, draggedId: string): number => {
    const list = listRef.current;
    if (list === null) return 0;
    let index = 0;
    for (const row of list.children) {
      if (!(row instanceof HTMLElement) || row.dataset.rowId === draggedId) continue;
      const rect = row.getBoundingClientRect();
      if (rect.top + rect.height / 2 < clientY) index += 1;
    }
    return index;
  };

  const onMove = useEffectEvent((event: PointerEvent) => {
    if (drag === null) return;
    const list = listRef.current;
    if (list !== null) {
      const bounds = list.getBoundingClientRect();
      if (event.clientY < bounds.top + SCROLL_EDGE_PX) list.scrollTop -= SCROLL_STEP_PX;
      else if (event.clientY > bounds.bottom - SCROLL_EDGE_PX) list.scrollTop += SCROLL_STEP_PX;
    }
    const next = move(drag.order, drag.id, indexUnder(event.clientY, drag.id));
    if (!isSameOrder(next, drag.order)) setDrag({ id: drag.id, order: next });
  });

  const onRelease = useEffectEvent(() => {
    if (drag === null) return;
    setDrag(null);
    if (!isSameOrder(drag.order, ids)) onReorder(drag.order);
  });

  // The pointer is followed on the window, not on the handle: the row is moved in the document as
  // the order changes, and an element that is moved lets go of a captured pointer.
  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener("pointermove", onMove, { signal });
    window.addEventListener("pointerup", onRelease, { signal });
    window.addEventListener("pointercancel", () => setDrag(null), { signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") setDrag(null);
      },
      { signal },
    );
    // A drag across the titles would otherwise select their text.
    document.documentElement.classList.add("is-reordering");
    return () => {
      controller.abort();
      document.documentElement.classList.remove("is-reordering");
    };
  }, [isDragging]);

  useEffect(() => {
    const id = refocusIdRef.current;
    if (id === null) return;
    refocusIdRef.current = null;
    handlesRef.current.get(id)?.focus();
  });

  return {
    listRef,
    order,
    draggingId: drag?.id ?? null,
    announcement,
    handleProps: (id, label) => ({
      ref: (element) => {
        if (element !== null) handlesRef.current.set(id, element);
        return () => {
          handlesRef.current.delete(id);
        };
      },
      onPointerDown: (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        // The press stays a press on the handle: no text selection starts, and the focus does not
        // move to a row that is about to be dragged away.
        event.preventDefault();
        setDrag({ id, order: ids });
      },
      onKeyDown: (event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        const index = ids.indexOf(id);
        const target = index + (event.key === "ArrowUp" ? -1 : 1);
        if (index === -1 || target < 0 || target >= ids.length) return;
        refocusIdRef.current = id;
        setAnnouncement(`${label} moved to position ${target + 1} of ${ids.length}`);
        onReorder(move(ids, id, target));
      },
    }),
  };
}
