import { useEffect, useEffectEvent, useState } from "react";
import { useBlocker } from "react-router";
import { Dialog } from "../ui/Dialog";
import type { Saver, SettledSaves } from "./useSaver";

// How long a held navigation waits for the saves before it asks the user. A save that answers
// sooner lets the page go without a word.
const ASK_AFTER_MS = 2000;

type LeaveGuardProps = {
  readonly saver: Saver;
  /** The addresses of the page itself, which a navigation between them does not leave. */
  readonly ownPaths: readonly string[];
};

// Holds a navigation that leaves the playbook's page until what the user changed is saved. Once the page
// is gone a save that fails has nobody to tell, and the edit would be lost without a word. Saved,
// the page goes on its way; otherwise the user is asked whether to try again, stay, or leave
// without the changes. Closing or reloading the tab is not the router's to hold: useSaver covers
// it with the browser's own prompt.
export function LeaveGuard({ saver, ownPaths }: LeaveGuardProps) {
  // Moving inside the page (the hash, the state, the other way of having a play open) leaves
  // nothing behind: the saver goes on under it.
  const blocker = useBlocker(
    ({ nextLocation }) => saver.hasUnsavedChanges && !ownPaths.includes(nextLocation.pathname),
  );
  const isHeld = blocker.state === "blocked";
  // What the dialog asks about, once it does: a save that failed, or one that takes long. It
  // stays on the failure through a retry, so the text does not change under the user's eyes.
  const [asking, setAsking] = useState<"nothing" | "slow" | "failed">("nothing");
  // Counts the tries of one held navigation, so that "Try again" runs the wait once more.
  const [attempt, setAttempt] = useState(0);

  const waitForSaves = useEffectEvent(() => saver.whenSettled());
  const onSettled = useEffectEvent((settled: SettledSaves) => {
    if (blocker.state !== "blocked") return;
    switch (settled) {
      case "saved":
        blocker.proceed();
        return;
      // This page's version went into a copy, and the workspace's notice says so: the user stays
      // to read it.
      case "displaced":
        setAsking("nothing");
        blocker.reset();
        return;
      case "failed":
        setAsking("failed");
        return;
      default: {
        const exhaustive: never = settled;
        return exhaustive;
      }
    }
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt runs the wait once more
  useEffect(() => {
    if (!isHeld) return;
    let isCurrent = true;
    void waitForSaves().then((settled) => {
      if (isCurrent) onSettled(settled);
    });
    // A request that neither answers nor fails would hold the user on the page with no way out.
    const timer = setTimeout(
      () => setAsking((current) => (current === "nothing" ? "slow" : current)),
      ASK_AFTER_MS,
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isHeld, attempt]);

  const stay = () => {
    setAsking("nothing");
    if (blocker.state === "blocked") blocker.reset();
  };

  const leave = () => {
    if (blocker.state === "blocked") blocker.proceed();
  };

  const hasFailed = asking === "failed";

  return (
    <Dialog
      title={hasFailed ? "Your latest changes aren't saved" : "Still saving your latest changes"}
      isOpen={isHeld && asking !== "nothing"}
      onClose={stay}
    >
      <p>
        {hasFailed
          ? "AirRaid couldn't save them. If you leave now, you'll lose them."
          : "This is taking longer than usual. If you leave now, you might lose them."}
      </p>
      <div className="form-actions">
        {hasFailed && (
          <button
            type="button"
            className="button button-small button-primary"
            disabled={saver.status === "saving"}
            onClick={() => setAttempt((current) => current + 1)}
          >
            Try again
          </button>
        )}
        <button type="button" className="button button-small button-danger" onClick={leave}>
          Leave without saving
        </button>
      </div>
    </Dialog>
  );
}
