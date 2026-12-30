const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const timeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

export function formatDay(at: number | null): string {
  return at === null ? "Never" : dateFormat.format(at);
}

export function formatTime(at: number | null): string {
  return at === null ? "Never" : timeFormat.format(at);
}

export function formatHandle(handle: string | null): string {
  return handle === null ? "No user ID yet" : `@${handle}`;
}

export function formatCode(code: string | null): string {
  return code ?? "No code yet";
}
