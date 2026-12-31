import { useEffect, useRef } from "react";

type EnlargedDiagramProps = {
  readonly src: string;
  readonly title: string;
  readonly onClose: () => void;
};

// The diagram over the whole window, for the letters in the symbols. A field is wider than it is
// deep, and across an upright phone a symbol is about 12px wide, its letters 5px high. Here the
// diagram takes the window's long side: on an upright phone it lies on its side, and the viewer
// turns the phone to read it, also one that is locked upright (published.css). Any tap puts it
// away, as do Escape and Android's back button, which are the dialog's own. Every way out goes
// through the dialog's close, since that is what hands the focus back to the diagram.
export function EnlargedDiagram({ src, title, onClose }: EnlargedDiagramProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="enlarged-diagram"
      aria-label={`Diagram of ${title}, enlarged`}
      onClose={(event) => {
        // The close event comes after the fact. One from an effect that was cleaned up and run
        // again (React's strict mode) arrives when the dialog is open once more.
        if (!event.currentTarget.open) onClose();
      }}
    >
      <button
        type="button"
        className="enlarged-diagram-sheet"
        onClick={() => dialogRef.current?.close()}
      >
        <img src={src} alt="" />
        <span className="enlarged-diagram-close">Close</span>
      </button>
    </dialog>
  );
}
