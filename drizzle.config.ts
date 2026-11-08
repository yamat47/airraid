import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./drizzle/schema.ts",
  // wrangler d1 migrations apply reads the same directory (migrations_dir in wrangler.jsonc).
  out: "./drizzle/migrations",
});
