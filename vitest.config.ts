import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    // The tests run inside workerd with the bindings from wrangler.jsonc, against local D1 and R2.
    cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } }),
  ],
  test: {
    include: ["src/worker/**/*.test.ts", "src/shared/**/*.test.ts"],
  },
});
