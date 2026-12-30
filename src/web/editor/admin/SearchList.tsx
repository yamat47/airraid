import { type FormEvent, useId } from "react";
import { useLocation, useNavigate } from "react-router";
import { ADMIN_PAGE_SIZE } from "../../../shared/admin";

export type Search = {
  readonly query: string;
  readonly page: number;
};

function readSearch(state: unknown): Search {
  if (
    typeof state === "object" &&
    state !== null &&
    "query" in state &&
    typeof state.query === "string" &&
    "page" in state &&
    typeof state.page === "number"
  ) {
    return { query: state.query, page: state.page };
  }
  return { query: "", page: 1 };
}

/**
 * What a list is narrowed to and the page of it that is shown. It lives in the history entry and
 * not in the address: Back from an account returns to the list as it was, and what was searched
 * for, an email address or the address of a link, is in no log of requested pages.
 */
export function useSearch(): readonly [Search, (next: Search) => void] {
  const location = useLocation();
  const navigate = useNavigate();
  const setSearch = (next: Search) => {
    void navigate(location.pathname, { state: next });
  };
  return [readSearch(location.state), setSearch];
}

type SearchFormProps = {
  readonly label: string;
  readonly query: string;
  readonly onSearch: (query: string) => void;
};

export function SearchForm({ label, query, onSearch }: SearchFormProps) {
  const inputId = useId();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get("query");
    onSearch(typeof typed === "string" ? typed.trim() : "");
  };

  return (
    // Keyed by the query, so that Back and Forward show the field as it was for that list.
    <form key={query} className="admin-search" onSubmit={submit}>
      <div className="field">
        <label htmlFor={inputId}>{label}</label>
        <input id={inputId} name="query" type="search" defaultValue={query} autoComplete="off" />
      </div>
      <button type="submit" className="button button-small">
        Search
      </button>
    </form>
  );
}

type PagerProps = {
  readonly page: number;
  readonly total: number;
  /** What is counted, in the plural: "accounts". */
  readonly noun: string;
  readonly onPage: (page: number) => void;
};

export function Pager({ page, total, noun, onPage }: PagerProps) {
  const first = (page - 1) * ADMIN_PAGE_SIZE + 1;
  const last = Math.min(page * ADMIN_PAGE_SIZE, total);

  return (
    <div className="admin-pager">
      <span className="muted">
        {total === 0 ? `No ${noun}` : `${first} to ${last} of ${total} ${noun}`}
      </span>
      <button
        type="button"
        className="button button-small"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <button
        type="button"
        className="button button-small"
        disabled={last >= total}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
