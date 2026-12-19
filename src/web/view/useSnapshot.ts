import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { fetchSnapshot, type SnapshotResult } from "./api";

export type SnapshotState = { readonly status: "loading" } | SnapshotResult;

type Load = {
  readonly token: string;
  /** The request that is out. A new load aborts it, so its answer never lands on a later one. */
  readonly controllerRef: RefObject<AbortController | null>;
  readonly setState: Dispatch<SetStateAction<SnapshotState>>;
  /**
   * A refresh under a page that is already showing something. It does not pass through "loading",
   * and when it fails the page keeps what it shows: a failed request says nothing about the playbook.
   */
  readonly isRefresh: boolean;
};

function loadSnapshot({ token, controllerRef, setState, isRefresh }: Load) {
  controllerRef.current?.abort();
  const controller = new AbortController();
  controllerRef.current = controller;
  if (!isRefresh) setState({ status: "loading" });

  const apply = (result: SnapshotResult) => {
    if (controller.signal.aborted) return;
    setState((current) => {
      if (isRefresh && result.status === "failed" && current.status !== "loading") return current;
      // The same answer keeps the object, so a refresh that found nothing new renders nothing.
      return JSON.stringify(current) === JSON.stringify(result) ? current : result;
    });
  };
  fetchSnapshot(token, controller.signal).then(apply, () => apply({ status: "failed" }));
}

/**
 * The snapshot behind the token. It is fetched when the page opens and again on `reload` (after
 * the password was entered), and refreshed when the page comes back into view and on `refresh`:
 * a phone keeps the tab for days, and meanwhile the coach publishes again, sets a password, or
 * revokes the link.
 */
export function useSnapshot(token: string): {
  readonly state: SnapshotState;
  readonly reload: () => void;
  /** For an image that failed to load, which is how a publish since the last fetch shows itself. */
  readonly refresh: () => void;
} {
  const [state, setState] = useState<SnapshotState>({ status: "loading" });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    loadSnapshot({ token, controllerRef, setState, isRefresh: false });

    const refresh = () => loadSnapshot({ token, controllerRef, setState, isRefresh: true });
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    // A page restored from the back/forward cache comes back as it was left, without a load.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
      controllerRef.current?.abort();
    };
  }, [token]);

  return {
    state,
    reload: () => loadSnapshot({ token, controllerRef, setState, isRefresh: false }),
    refresh: () => loadSnapshot({ token, controllerRef, setState, isRefresh: true }),
  };
}
