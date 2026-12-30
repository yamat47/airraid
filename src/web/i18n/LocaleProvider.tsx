import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { type Locale, readLocale, storeLocale } from "./locale";
import type { Messages } from "./messages";

type LocaleContextValue = {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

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
  const value = use(LocaleContext);
  if (value === null) throw new Error("useLocale is called outside LocaleProvider");
  return value;
}

/** The messages in the language the page is shown in. */
export function useMessages<M>(messages: Messages<M>): M {
  return messages[useLocale().locale];
}
