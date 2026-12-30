import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { DEFAULT_LOCALE, type Locale, readLocale, storeLocale } from "./locale";
import type { Messages } from "./messages";

type LocaleContextValue = {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
};

// Without a provider above it a screen is in English. The editor entry has none yet: its own
// screens are written in English only, and the published playbook it shows among them should not
// be the one part in another language.
const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {
    throw new Error("The language is changed under a LocaleProvider");
  },
});

type LocaleProviderProps = {
  readonly children: ReactNode;
};

// One provider at the root of an entry: every screen of the entry is in one language at a time.
export function LocaleProvider({ children }: LocaleProviderProps) {
  const [locale, setLocaleState] = useState(readLocale);

  // The document's own language follows the choice: a screen reader picks its voice by it, and the
  // stylesheets set Japanese type by it.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (next: Locale) => {
    storeLocale(next);
    setLocaleState(next);
  };

  return <LocaleContext value={{ locale, setLocale }}>{children}</LocaleContext>;
}

export function useLocale(): LocaleContextValue {
  return use(LocaleContext);
}

/** The messages in the language the page is shown in. */
export function useMessages<M>(messages: Messages<M>): M {
  return messages[useLocale().locale];
}
