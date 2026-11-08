import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { fetchSnapshot, type SnapshotResult } from "./api";

export type SnapshotState = { readonly status: "loading" } | SnapshotResult;

function loadSnapshot(
  token: string,
  controller: AbortController,
  setState: Dispatch<SetStateAction<SnapshotState>>,
) {
  setState({ status: "loading" });
  fetchSnapshot(token, controller.signal)
    .then((result) => {
      if (!controller.signal.aborted) setState(result);
    })
    .catch(() => {
      if (!controller.signal.aborted) setState({ status: "failed" });
    });
}

/**
 * The snapshot behind the token, fetched when the page opens and again on `reload` (after the
 * password was entered). A load that is still out when another starts, or when the page unmounts,
 * is aborted, so its answer never lands on top of a later one.
 */
export function useSnapshot(token: string): {
  readonly state: SnapshotState;
  readonly reload: () => void;
} {
  const [state, setState] = useState<SnapshotState>({ status: "loading" });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    loadSnapshot(token, controller, setState);
    return () => controller.abort();
  }, [token]);

  const reload = () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    loadSnapshot(token, controller, setState);
  };

  return { state, reload };
}
