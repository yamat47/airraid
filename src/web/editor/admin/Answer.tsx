import type { ReactNode } from "react";
import type { AdminAnswer } from "./AdminLock";

type AnswerProps<Answer> = {
  readonly answer: AdminAnswer<Answer>;
  /** What the page says when the account or the playbook is not there. */
  readonly missing?: string;
  readonly children: (answer: Answer) => ReactNode;
};

// The states every page under /admin has before it has its answer.
export function Answer<T>({
  answer,
  missing = "There is nothing here.",
  children,
}: AnswerProps<T>) {
  if (answer.status === "loading") return <p className="muted">Loading.</p>;
  if (answer.status === "missing") return <p className="notice">{missing}</p>;
  if (answer.status === "error") {
    return <p className="notice notice-error">This could not be loaded. Reload the page.</p>;
  }
  return children(answer.answer);
}
