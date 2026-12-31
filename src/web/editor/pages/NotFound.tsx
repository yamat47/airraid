import { Link } from "react-router";
import { useDocumentTitle } from "../../useDocumentTitle";

// Every path outside /api and /v gets the editor entry from the Worker, so an address no route
// matches arrives here, not at a 404 of the Worker.
export function NotFound() {
  useDocumentTitle("Page not found");
  return (
    <main className="field-screen">
      <div>
        <h1>AirRaid</h1>
        <p>There's no page at this address.</p>
        <Link to="/" className="button button-primary">
          Back to AirRaid
        </Link>
      </div>
    </main>
  );
}
