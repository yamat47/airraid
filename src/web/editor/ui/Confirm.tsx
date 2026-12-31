import { createContext, type ReactNode, use, useEffect, useId, useRef, useState } from "react";

export type Confirmation = {
  /** The question, which names what is acted on. */
  readonly title: string;
  /** What follows from going ahead, where the question does not say it. */
  readonly consequence?: string;
  /** The label of the button that goes ahead: the action's own verb, not "OK". */
  readonly action: string;
  /** The action deletes or removes something. Its button is drawn as the one that destroys. */
  readonly isDestructive?: boolean;
};

/** Asks, and answers whether the user went ahead. Closing the dialog any other way is a no. */
export type Confirm = (confirmation: Confirmation) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

export function useConfirm(): Confirm {
  const confirm = use(ConfirmContext);
  if (confirm === null) throw new Error("useConfirm needs a ConfirmProvider above it");
  return confirm;
}

type Pending = {
  readonly confirmation: Confirmation;
  readonly answer: (isConfirmed: boolean) => void;
  /** What had the focus when the question was asked, and the button of the popover it was in. */
  readonly askedFrom: Element | null;
  readonly popoverOpener: HTMLElement | null;
};

// The button that opens the popover an element is in, if it is in one.
function popoverOpenerOf(element: Element | null): HTMLElement | null {
  const popover = element?.closest("[popover]");
  if (popover == null || popover.id === "") return null;
  return document.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(popover.id)}"]`);
}

// The one dialog every confirmation of the application is asked in, in place of the browser's
// own: that one names the site's address over the question, cannot say what its buttons do, and
// freezes the page behind it. It is a modal <dialog> opened after whatever asked, so it lies over
// a dialog that is open already (Share) and leaves it as it was.
export function ConfirmProvider({ children }: { readonly children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const consequenceId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || pending === null) return;
    dialog.showModal();
    // The browser puts the focus on the first button, which is the one that goes ahead. A key
    // held a moment too long on "Delete" would then answer the question it has just asked.
    cancelRef.current?.focus();
    // The question belongs to the page it was asked on: going back takes it away unanswered.
    const close = () => dialog.close();
    window.addEventListener("popstate", close);
    return () => {
      window.removeEventListener("popstate", close);
      dialog.close();
      // A modal closes the popover under it, and what asked from inside one is gone with it. The
      // browser then has nowhere to return the focus to, so it goes to the popover's button.
      if (pending.askedFrom?.isConnected !== true) pending.popoverOpener?.focus();
    };
  }, [pending]);

  const confirm: Confirm = (confirmation) =>
    new Promise((resolve) => {
      const askedFrom = document.activeElement;
      const popoverOpener = popoverOpenerOf(askedFrom);
      setPending({ confirmation, answer: resolve, askedFrom, popoverOpener });
    });

  const answer = (isConfirmed: boolean) => {
    pending?.answer(isConfirmed);
    setPending(null);
  };

  // What Escape ends in. The event of a dialog that was answered arrives late, and a question
  // asked in the meantime has opened the dialog again: that one is not its to answer.
  const answerNoOnClose = () => {
    if (dialogRef.current?.open !== true) answer(false);
  };

  return (
    <ConfirmContext value={confirm}>
      {children}
      <dialog
        ref={dialogRef}
        className="dialog confirm"
        onClose={answerNoOnClose}
        aria-labelledby={titleId}
        aria-describedby={
          pending?.confirmation.consequence === undefined ? undefined : consequenceId
        }
      >
        {pending !== null && (
          <>
            <h2 id={titleId}>{pending.confirmation.title}</h2>
            {pending.confirmation.consequence !== undefined && (
              <p id={consequenceId}>{pending.confirmation.consequence}</p>
            )}
            <div className="form-actions">
              <button
                ref={cancelRef}
                type="button"
                className="button button-small button-quiet"
                onClick={() => answer(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={
                  pending.confirmation.isDestructive === true
                    ? "button button-small button-primary button-danger"
                    : "button button-small button-primary"
                }
                onClick={() => answer(true)}
              >
                {pending.confirmation.action}
              </button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmContext>
  );
}
