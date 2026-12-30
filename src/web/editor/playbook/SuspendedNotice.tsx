import { CONTACT_EMAIL } from "../legal/operator";

// On the pages of a playbook the operator suspended. Its coaches still read it, and the Worker
// refuses what would change it (403 `playbook_suspended`), so the controls for that are left out.
export function SuspendedNotice() {
  return (
    <p className="published-banner notice notice-warn" role="status">
      <span>
        The operator has suspended this playbook under the terms of use. Its links do not open and
        it cannot be changed. To ask why, write to{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </span>
    </p>
  );
}
