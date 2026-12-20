// The colors a tag can have. A tag stores the name of one; the stylesheets of the two entries map
// the names to the same colors (src/web/tags/tags.css), so a color can be retuned without touching
// a row, and a published snapshot keeps reading right.
export const TAG_COLORS = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
] as const;
export type TagColor = (typeof TAG_COLORS)[number];
