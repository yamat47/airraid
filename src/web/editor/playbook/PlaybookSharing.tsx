import { useEffect, useState } from "react";
import type { PublishedSnapshot, ViewLink } from "../../../shared/api";
import { getSnapshot, getViewLink } from "../api";
import { FailureNotice } from "../ui/FailureNotice";
import { ShareDialog } from "./ShareDialog";

/** The playbook list with the Share dialog of one playbook open. */
export function sharePath(playbookId: string): string {
  return `/playbooks?share=${encodeURIComponent(playbookId)}`;
}

type PlaybookSharingProps = {
  readonly playbookId: string;
  readonly title: string;
  readonly onTransferred: () => void;
  /** The dialog was opened by a "Copy link" the browser refused, and says so. */
  readonly wasCopyRefused?: boolean;
  readonly onClose: () => void;
};

type Published = {
  readonly snapshot: PublishedSnapshot | null;
  readonly viewLink: ViewLink | null;
};

// The Share dialog on the pages that do not hold what it shows, the playbook list and the page
// of a playbook: it reads what the viewers have and opens once that is known, so that it never
// says "Nothing is published" of a playbook that is.
export function PlaybookSharing({
  playbookId,
  title,
  onTransferred,
  wasCopyRefused = false,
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
      <FailureNotice
        message={`Couldn't load the sharing settings for "${title}". Try again.`}
        onDismiss={onClose}
      />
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
      wasCopyRefused={wasCopyRefused}
      onClose={onClose}
    />
  );
}
