const dayFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const dayInFullFormat = new Intl.DateTimeFormat("en", { dateStyle: "long" });

/** A day with the month abbreviated: "Dec 30, 2026". */
export function formatDay(time: number): string {
  return dayFormat.format(time);
}

/** A day with the month written out: "December 30, 2026". */
export function formatDayInFull(time: number): string {
  return dayInFullFormat.format(time);
}

export function describePlayCount(count: number): string {
  return count === 1 ? "1 play" : `${count} plays`;
}
