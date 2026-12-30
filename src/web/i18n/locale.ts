// The languages the screens are written in. The first one is what a browser gets when it asks for
// none of them.
export const LOCALES = ["en", "ja"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = LOCALES[0];

// Each language under its own name, which is how a reader who cannot read the page finds theirs.
export const LOCALE_NAMES: { readonly [L in Locale]: string } = { en: "English", ja: "日本語" };

// The choice is kept in the browser and not on the account: a player has no account, and the Worker
// answers with codes and never with a sentence, so nothing on the server needs to know it.
const STORAGE_KEY = "airraid.locale";

function isLocale(value: unknown): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

// The language to show: the one chosen in this browser, otherwise the first of the browser's
// preferred languages that the screens are written in.
function pickLocale(chosen: string | null, preferred: readonly string[]): Locale {
  if (isLocale(chosen)) return chosen;
  for (const tag of preferred) {
    const [language] = tag.toLowerCase().split("-");
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
}

// A browser that blocks storage throws on the access itself. The page then follows the browser's
// languages and forgets a choice on reload, which is all it can do.
export function readLocale(): Locale {
  let chosen: string | null = null;
  try {
    chosen = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // See above.
  }
  return pickLocale(chosen, window.navigator.languages);
}

export function storeLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // See readLocale.
  }
}
