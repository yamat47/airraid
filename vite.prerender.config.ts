import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// The second half of `pnpm run build`: writes landing.html, the editor entry with the landing page
// rendered into it, which the Worker serves for / ("The landing page" in docs/design.md). The
// first half (vite.config.ts) leaves the page an empty root that a script fills, and a reader that
// runs no script, as most crawlers do not, finds a title and a description there.
//
// This build compiles the page for Node, and the plugin below renders it once and puts the HTML
// into the index.html the first half wrote.

// Where the Cloudflare plugin writes the client build, and this build its module.
const CLIENT = ".cloudflare/output/v1/workers/default/assets";
const OUT = ".cloudflare/prerender";

const ADDRESS = "https://airraid.yamat47.me/";

// The name Google shows over a result is read from this on the home page, before og:site_name:
// https://developers.google.com/search/docs/appearance/site-names
const SITE_NAME = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "AirRaid",
  url: ADDRESS,
});

function replaceOnce(html: string, from: string, to: string): string {
  if (html.split(from).length !== 2) {
    throw new Error(`index.html was expected to hold ${from} once`);
  }
  return html.replace(from, () => to);
}

function writeLandingHtml(): Plugin {
  return {
    name: "airraid:landing-html",
    async closeBundle() {
      const indexPath = path.join(CLIENT, "index.html");
      if (!existsSync(indexPath)) {
        throw new Error(`${indexPath} is not there: the client is built first (pnpm run build)`);
      }
      const index = await readFile(indexPath, "utf8");

      const built = pathToFileURL(path.resolve(OUT, "prerender.js")).href;
      const { title, renderLanding } = (await import(built)) as {
        title: string;
        renderLanding: () => string;
      };
      const rendered = renderLanding();

      // A picture is named after its contents by both builds. Had they come to differ in how they
      // name a file, the page would ask for pictures that are not there.
      for (const [, file] of rendered.matchAll(/"(\/assets\/[^"]+)"/g)) {
        if (file !== undefined && !existsSync(path.join(CLIENT, file))) {
          throw new Error(`the landing page names ${file}, which the client build does not hold`);
        }
      }

      // React puts the pictures to fetch early in front of the page. They belong in the head,
      // and the root holds what the browser's first render holds and nothing else.
      const preloads = /^(?:<link [^>]*>)*/.exec(rendered)?.[0] ?? "";
      const page = rendered.slice(preloads.length);

      let html = replaceOnce(index, "<title>AirRaid</title>", `<title>${title}</title>`);
      html = replaceOnce(
        html,
        "</head>",
        [
          // The address is opened with more behind it, such as where a link was followed from.
          `  <link rel="canonical" href="${ADDRESS}" />`,
          `    <script type="application/ld+json">${SITE_NAME}</script>`,
          `    ${preloads}`,
          "  </head>",
        ].join("\n"),
      );
      html = replaceOnce(html, '<div id="root"></div>', `<div id="root">${page}</div>`);
      await writeFile(path.join(CLIENT, "landing.html"), html);
    },
  };
}

export default defineConfig({
  plugins: [react(), writeLandingHtml()],
  build: {
    ssr: "src/web/editor/prerender.tsx",
    outDir: OUT,
    emptyOutDir: true,
    // The client build holds them already.
    copyPublicDir: false,
  },
});
