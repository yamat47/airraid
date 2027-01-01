import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // The Cloudflare plugin runs the Worker from cloudflare.config.ts inside the dev server, with
  // local D1 and R2, and builds the Worker and the client bundle into .cloudflare/output.
  plugins: [react(), cloudflare()],
  environments: {
    // Four entries: the editor, the view page (/v/*), the page of a play link (/p/*), and the
    // sample (/sample), see docs/design.md.
    // They are set on the client environment only; a top-level input would also become the Worker's.
    client: {
      build: {
        rollupOptions: {
          input: {
            editor: "index.html",
            view: "v.html",
            play: "p.html",
            sample: "sample.html",
          },
        },
      },
    },
  },
  // The dev server runs in a container, so it has to listen beyond the container's loopback.
  server: { host: true, strictPort: true },
  preview: { host: true },
});
