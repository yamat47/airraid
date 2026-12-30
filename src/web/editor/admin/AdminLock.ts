import { createContext, use, useEffect, useEffectEvent, useState } from "react";
import { ApiError } from "../api";

// What a page under /admin does when an answer says that the hour of the passphrase is over: the
// gate (AdminGate) shows the prompt again in the page's place.
export const AdminLockContext = createContext<() => void>(() => {});

export type AdminAnswer<Answer> =
  | { readonly status: "loading" }
  | { readonly status: "missing" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly answer: Answer };

type Loaded<Answer> = {
  /** What the answer was read for, so that it is not shown for the next thing asked. */
  readonly key: string;
  readonly result: Exclude<AdminAnswer<Answer>, { status: "loading" }>;
};

/**
 * Reads one answer of the operator's API, again whenever `key` changes. 401 locks the pages; 404
 * is "missing", the account or the playbook that is not there.
 */
export function useAdminAnswer<Answer>(
  key: string,
  read: (signal: AbortSignal) => Promise<Answer>,
): AdminAnswer<Answer> {
  const lock = use(AdminLockContext);
  const [loaded, setLoaded] = useState<Loaded<Answer> | null>(null);
  const readLatest = useEffectEvent(read);
  const lockLatest = useEffectEvent(lock);

  useEffect(() => {
    const controller = new AbortController();
    readLatest(controller.signal)
      .then((answer) => setLoaded({ key, result: { status: "ready", answer } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          lockLatest();
          return;
        }
        const status = error instanceof ApiError && error.status === 404 ? "missing" : "error";
        setLoaded({ key, result: { status } });
      });
    return () => controller.abort();
  }, [key]);

  return loaded?.key === key ? loaded.result : { status: "loading" };
}
