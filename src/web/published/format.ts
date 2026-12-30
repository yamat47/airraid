// A day is written one way on every screen, so that a list and the dialog opened from it do not
// disagree about the same date. The printed sheet writes the month out, as a cover is dated. So do
// the privacy policy and the terms, which keep their own format: their day is one of the calendar
// and not a moment (`LegalPage`).
const dayFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const dayAndTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const printedDayFormat = new Intl.DateTimeFormat("en", { dateStyle: "long" });

export function formatDay(at: number): string {
  return dayFormat.format(at);
}

export function formatDayAndTime(at: number): string {
  return dayAndTimeFormat.format(at);
}

export function formatPrintedDay(at: number): string {
  return printedDayFormat.format(at);
}

export function describePlayCount(count: number): string {
  return count === 1 ? "1 play" : `${count} plays`;
}
