import type { Locale } from "./locale";

// A sentence with a variable in it is a function of that variable, so each language orders the
// words and counts its plurals its own way.
type Message = string | ((...args: never[]) => string);

type MessageTree = { readonly [key: string]: Message | MessageTree };

export type Messages<M> = { readonly [L in Locale]: M };

/**
 * The same messages in every language. The shape is taken from the English ones, so a message
 * missing from another language, or one that takes other arguments there, is a type error.
 */
export function defineMessages<M extends MessageTree>(en: M, ja: NoInfer<M>): Messages<M> {
  return { en, ja };
}
