import { CONTACT_EMAIL } from "../legal/operator";

// On the pages of a playbook the operator suspended. Its coaches still read it, and the Worker
// refuses what would change it (403 `playbook_suspended`), so the controls for that are left out.
export function SuspendedNotice() {
  return (
    <p className="published-banner notice notice-warn" role="status">
      <span>
        This playbook has been suspended under the terms of use. Its links don't work and it can't
        be changed. To ask why, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </span>
    </p>
  );
}
