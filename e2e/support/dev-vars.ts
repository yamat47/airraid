import { readFileSync } from "node:fs";

// The variables the dev server and the flow have to agree on: the flow signs its session cookie
// with the BETTER_AUTH_SECRET the Worker verifies it with. A machine that has a .dev.vars keeps it:
// the Vite plugin reads that file before anything else, so the flow reads it too and nothing is written.
// A machine without one (CI, a fresh checkout) gets the values of e2e/dev.vars through the dev
// server's environment instead (playwright.config.ts). The flow never creates .dev.vars: a copy of
// the e2e values there would later be taken for the configuration of `make up`, with the port of
// the container in BETTER_AUTH_URL.

const OWN_FILE = ".dev.vars";
const E2E_FILE = "e2e/dev.vars";

export type DevVars = {
  readonly values: Readonly<Record<string, string>>;
  /** Whether the values are the machine's own .dev.vars, which the dev server reads by itself. */
  readonly isOwnFile: boolean;
};

function readIfPresent(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

function parse(text: string): Record<string, string> {
  return Object.fromEntries(
    text
      .split("\n")
      .filter((line) => line.trim() !== "" && !line.startsWith("#"))
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()] as const;
      }),
  );
}

export function loadDevVars(): DevVars {
  const own = readIfPresent(OWN_FILE);
  if (own !== undefined) return { values: parse(own), isOwnFile: true };
  return { values: parse(readFileSync(E2E_FILE, "utf8")), isOwnFile: false };
}
