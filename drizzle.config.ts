import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./drizzle/schema.ts",
  // cf d1 migrations apply reads the same directory (the db:migrate scripts in package.json).
  out: "./drizzle/migrations",
});
