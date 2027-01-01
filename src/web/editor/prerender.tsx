import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { documentTitle } from "../useDocumentTitle";
import { EditorRoot } from "./EditorRoot";
import { LANDING_TITLE, Landing } from "./pages/Landing";

// The landing page as HTML, for the build to write into landing.html (vite.prerender.config.ts,
// which compiles this module for Node; no entry imports it). The browser takes the elements over
// as its own first render (main.tsx), so they are rendered as that one is: under EditorRoot, at
// "/", with the session not yet known.

export const title = documentTitle(LANDING_TITLE);

export function renderLanding(): string {
  return renderToString(
    <EditorRoot>
      <StaticRouter location="/">
        <Landing />
      </StaticRouter>
    </EditorRoot>,
  );
}
