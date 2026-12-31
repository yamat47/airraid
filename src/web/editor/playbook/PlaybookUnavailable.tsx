import { Link } from "react-router";
import { useDocumentTitle } from "../../useDocumentTitle";
import { AppHeader } from "../AppHeader";
import { usePlaybookPlace } from "./place";

type PlaybookUnavailableProps = {
  /** The playbook is not there for this user, or the request for it failed. */
  readonly reason: "not-found" | "error";
};

// What View and Edit show in place of a playbook they could not load.
export function PlaybookUnavailable({ reason }: PlaybookUnavailableProps) {
  useDocumentTitle(reason === "not-found" ? "Playbook not found" : "Playbook not available");
  const place = usePlaybookPlace();
  return (
    <>
      <AppHeader />
      <main className="page">
        {reason === "not-found" ? (
          <>
            <h1>Playbook not found</h1>
            <p>
              It may have been deleted, or you may not have access to it.
              {place.isSignedIn && (
                <>
                  {" "}
                  <Link to="/playbooks">Back to your playbooks</Link>.
                </>
              )}
            </p>
          </>
        ) : (
          <p className="notice notice-error">Couldn't load the playbook. Reload the page.</p>
        )}
      </main>
    </>
  );
}
