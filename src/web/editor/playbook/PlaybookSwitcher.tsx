import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { PlaybookListItem } from "../../../shared/api";
import { usePopover } from "../../usePopover";
import { getPlaybooks } from "../api";
import { CheckIcon, ChevronDownIcon } from "../ui/icons";

type PlaybookSwitcherProps = {
  readonly currentId: string;
};

// The control next to the playbook's title that goes to another playbook without passing through
// the list page: a search field over the user's playbooks.
export function PlaybookSwitcher({ currentId }: PlaybookSwitcherProps) {
  const popover = usePopover();

  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label="Switch playbook"
        title="Switch playbook"
        {...popover.triggerProps}
      >
        <ChevronDownIcon />
      </button>
      <div className="popover switcher" {...popover.popoverProps}>
        {/* Mounted while open only, so every opening starts from an empty search and a fresh list. */}
        {popover.isOpen && <SwitcherList currentId={currentId} onPick={popover.close} />}
      </div>
    </>
  );
}

type ListState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly playbooks: readonly PlaybookListItem[] };

type SwitcherListProps = {
  readonly currentId: string;
  readonly onPick: () => void;
};

function SwitcherList({ currentId, onPick }: SwitcherListProps) {
  const navigate = useNavigate();
  const listRef = useRef<HTMLUListElement>(null);
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getPlaybooks(controller.signal)
      .then(({ playbooks }) => setState({ status: "ready", playbooks }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  const wanted = query.trim().toLowerCase();
  const matches =
    state.status === "ready"
      ? state.playbooks.filter((playbook) => playbook.title.toLowerCase().includes(wanted))
      : [];

  const focusLink = (index: number) => {
    listRef.current?.querySelectorAll("a")[index]?.focus();
  };

  // Enter opens the first match, so typing a few letters and Enter is enough. The keys that end an
  // input method's conversion are left to it, as in RenameField.
  const handleSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusLink(0);
    }
    const first = matches[0];
    if (event.key === "Enter" && first !== undefined) {
      event.preventDefault();
      onPick();
      void navigate(`/playbooks/${first.id}`);
    }
  };

  const handleLinkKey = (event: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    focusLink(
      Math.min(Math.max(index + (event.key === "ArrowDown" ? 1 : -1), 0), matches.length - 1),
    );
  };

  return (
    <>
      <p className="switcher-heading">Switch playbook</p>
      <input
        // biome-ignore lint/a11y/noAutofocus: the search is what the popover was opened for
        autoFocus
        className="switcher-search"
        type="search"
        aria-label="Search playbooks"
        placeholder="Search playbooks"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={handleSearchKey}
      />
      {state.status === "loading" && <p className="switcher-note muted">Loading…</p>}
      {state.status === "error" && (
        <p className="switcher-note muted">
          Couldn't load your playbooks. Close this and try again.
        </p>
      )}
      {state.status === "ready" && matches.length === 0 && (
        <p className="switcher-note muted">No playbooks match.</p>
      )}
      <ul ref={listRef} className="switcher-list">
        {matches.map((playbook, index) => (
          <li key={playbook.id}>
            <Link
              to={`/playbooks/${playbook.id}`}
              className="switcher-item"
              aria-current={playbook.id === currentId ? "page" : undefined}
              onClick={onPick}
              onKeyDown={(event) => handleLinkKey(event, index)}
            >
              <span className="switcher-check">{playbook.id === currentId && <CheckIcon />}</span>
              <span className="switcher-title">{playbook.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
