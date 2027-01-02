function twoDigits(part: number): string {
  return String(part).padStart(2, "0");
}

/**
 * A day as every screen and the printed sheet write it, "2026/12/30", in the reader's time zone.
 * The order is the one no reader takes for another, which "12/30/2026" and "30/12/2026" are not.
 */
export function formatDay(time: number): string {
  const day = new Date(time);
  return `${day.getFullYear()}/${twoDigits(day.getMonth() + 1)}/${twoDigits(day.getDate())}`;
}

/** A day with the time after it, to the second, on the clock of 24 hours: "2026/12/30 18:05:09". */
export function formatDayAndTime(time: number): string {
  const at = new Date(time);
  const clock = [at.getHours(), at.getMinutes(), at.getSeconds()].map(twoDigits).join(":");
  return `${formatDay(time)} ${clock}`;
}

export function describePlayCount(count: number): string {
  return count === 1 ? "1 play" : `${count} plays`;
}
