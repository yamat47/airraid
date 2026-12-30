import { useDocumentTitle } from "../../useDocumentTitle";

// What stands in for a page that threw while it rendered. The router catches the error, and its
// own screen for it is a stack trace under a heading written for a developer.
export function PageError() {
  useDocumentTitle("Something went wrong");
  return (
    <main className="field-screen">
      <div>
        <h1>Airraid</h1>
        <p>This page ran into a problem. Reload it to try again.</p>
        <button
          type="button"
          className="button button-primary"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    </main>
  );
}
