import { useEffect, useState } from "react";
import type { PublishedSnapshot, ViewLink } from "../../../shared/api";
import { getSnapshot, getViewLink } from "../api";
import { ShareDialog } from "./ShareDialog";

/** The playbook list with the Share dialog of one playbook open. */
export function sharePath(playbookId: string): string {
  return `/playbooks?share=${encodeURIComponent(playbookId)}`;
}

type PlaybookSharingProps = {
  readonly playbookId: string;
  readonly title: string;
  readonly onTransferred: () => void;
  readonly onClose: () => void;
};

type Published = {
  readonly snapshot: PublishedSnapshot | null;
  readonly viewLink: ViewLink | null;
};

// The Share dialog over the playbook list, where nothing of the playbook but its title is loaded:
// it opens once what the players have is known, so that it never says "Nothing is published" of a
// playbook that is.
export function PlaybookSharing({
  playbookId,
  title,
  onTransferred,
  onClose,
}: PlaybookSharingProps) {
  const [published, setPublished] = useState<Published | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getSnapshot(playbookId, controller.signal),
      getViewLink(playbookId, controller.signal),
    ])
      .then(([{ snapshot }, { viewLink }]) => setPublished({ snapshot, viewLink }))
      .catch(() => {
        if (!controller.signal.aborted) setHasFailed(true);
      });
    return () => controller.abort();
  }, [playbookId]);

  if (hasFailed) {
    return (
      <p className="notice notice-error" role="alert">
        The sharing of "{title}" could not be loaded.
        <button type="button" className="button button-small button-quiet" onClick={onClose}>
          Dismiss
        </button>
      </p>
    );
  }

  return (
    <ShareDialog
      playbookId={playbookId}
      title={title}
      snapshot={published?.snapshot ?? null}
      viewLink={published?.viewLink ?? null}
      onViewLinkChange={(viewLink) =>
        setPublished((current) => (current === null ? null : { ...current, viewLink }))
      }
      onTransferred={onTransferred}
      isOpen={published !== null}
      onClose={onClose}
    />
  );
}
