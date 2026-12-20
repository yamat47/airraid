const publishedAtFormat = new Intl.DateTimeFormat("en", { dateStyle: "long" });

export function formatPublishedAt(publishedAt: number): string {
  return publishedAtFormat.format(publishedAt);
}

export function describePlayCount(count: number): string {
  return count === 1 ? "1 play" : `${count} plays`;
}
