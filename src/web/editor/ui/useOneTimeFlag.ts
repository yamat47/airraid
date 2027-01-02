import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

// What the previous page left in the history entry for this one ("the playbook is new", "this was
// just published", "the play you had open is not here"). It is read once and the entry is replaced
// without it, so a reload or a step back to the page does not act on it a second time.
export function useOneTimeValue(name: string): unknown {
  const location = useLocation();
  const navigate = useNavigate();
  const [value] = useState(() => (location.state as Record<string, unknown> | null)?.[name]);
  const isClearedRef = useRef(false);

  useEffect(() => {
    if (value === undefined || isClearedRef.current) return;
    isClearedRef.current = true;
    void navigate(location, { replace: true, state: null });
  }, [value, navigate, location]);

  return value;
}

export function useOneTimeFlag(name: string): boolean {
  return useOneTimeValue(name) === true;
}
