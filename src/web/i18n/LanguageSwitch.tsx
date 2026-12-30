import { useLocale, useMessages } from "./LocaleProvider";
import { LOCALE_NAMES, LOCALES } from "./locale";
import { defineMessages } from "./messages";

const switchMessages = defineMessages({ legend: "Language" }, { legend: "言語" });

// A page opens in the language the browser asks for. This is for the reader whose browser asks for
// another one than they read the playbook in.
export function LanguageSwitch() {
  const { locale, setLocale } = useLocale();
  const messages = useMessages(switchMessages);

  return (
    <fieldset className="language-switch">
      <legend className="visually-hidden">{messages.legend}</legend>
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={option === locale}
          onClick={() => setLocale(option)}
        >
          {LOCALE_NAMES[option]}
        </button>
      ))}
    </fieldset>
  );
}
