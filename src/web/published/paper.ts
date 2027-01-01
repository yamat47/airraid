// The papers the print layout is laid out for, in millimetres. `size` is the name `@page` knows
// the paper by.
export const PAPERS = {
  a4: { label: "A4", size: "A4", width: 210, height: 297 },
  letter: { label: "Letter", size: "letter", width: 215.9, height: 279.4 },
} as const;

export type Paper = keyof typeof PAPERS;

export const PAPER_NAMES = Object.keys(PAPERS) as readonly Paper[];

export function isPaper(value: unknown): value is Paper {
  return (PAPER_NAMES as readonly unknown[]).includes(value);
}

// Where Letter is the paper in the tray: the territories CLDR lists for it. Everywhere else prints
// on A4.
const LETTER_REGIONS: ReadonlySet<string> = new Set([
  "BZ",
  "CA",
  "CL",
  "CO",
  "CR",
  "GT",
  "MX",
  "NI",
  "PA",
  "PH",
  "PR",
  "SV",
  "US",
  "VE",
]);

/**
 * The paper a browser set to this language most likely prints on. A language without a region
 * stands for its most likely one ("en" for the United States).
 */
export function paperFor(language: string): Paper {
  try {
    const { region } = new Intl.Locale(language).maximize();
    return region !== undefined && LETTER_REGIONS.has(region) ? "letter" : "a4";
  } catch {
    // Not a language tag.
    return "a4";
  }
}

const PAPER_KEY = "airraid:paper";

// The paper chosen last, or the one the browser's language stands for. It is kept in the browser
// and not with the account or the playbook: it answers to the printer beside this screen, and a
// viewer has no account. A browser that refuses the storage keeps the choice for the visit.
export function readPaper(): Paper {
  try {
    const stored = window.localStorage.getItem(PAPER_KEY);
    if (isPaper(stored)) return stored;
  } catch {
    // The language decides.
  }
  return paperFor(navigator.language);
}

export function storePaper(paper: Paper): void {
  try {
    window.localStorage.setItem(PAPER_KEY, paper);
  } catch {
    // The state still holds it.
  }
}
