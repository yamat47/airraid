import { formatDayAndTime, formatDay as formatKnownDay } from "../../published/format";

export function formatDay(at: number | null): string {
  return at === null ? "Never" : formatKnownDay(at);
}

export function formatTime(at: number | null): string {
  return at === null ? "Never" : formatDayAndTime(at);
}

export function formatHandle(handle: string | null): string {
  return handle === null ? "No user ID yet" : `@${handle}`;
}

export function formatCode(code: string | null): string {
  return code ?? "No code yet";
}
