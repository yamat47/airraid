import { useId } from "react";

export type HandleSuggestions =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
  | { readonly status: "ready"; readonly handles: readonly string[] };

type HandleChoicesProps = {
  readonly suggestions: HandleSuggestions;
  readonly chosen: string | null;
  readonly onChoose: (handle: string) => void;
  /** Asks for other user IDs, after which `suggestions` is loading and then ready again. */
  readonly onShuffle: () => void;
};

// The user ID as a choice among a few the Worker offers, with a way to get other ones. Nothing is
// chosen to begin with: the ID stays for good, so it is the coach who picks it.
export function HandleChoices({ suggestions, chosen, onChoose, onShuffle }: HandleChoicesProps) {
  const name = useId();

  return (
    <fieldset className="handle-choices">
      <legend className="field-label">User ID</legend>
      <div className="handle-choices-list">
        {suggestions.status === "loading" && <p className="muted">Finding free IDs.</p>}
        {suggestions.status === "failed" && (
          <p className="field-error" role="alert">
            The IDs could not be loaded. Try again.
          </p>
        )}
        {suggestions.status === "ready" &&
          suggestions.handles.map((handle) => (
            <label key={handle} className="handle-choice">
              <input
                type="radio"
                name={name}
                value={handle}
                checked={handle === chosen}
                onChange={() => onChoose(handle)}
              />
              @{handle}
            </label>
          ))}
      </div>
      <button
        type="button"
        className="link-button handle-choices-shuffle"
        disabled={suggestions.status === "loading"}
        onClick={onShuffle}
      >
        {suggestions.status === "failed" ? "Try again" : "Show other IDs"}
      </button>
    </fieldset>
  );
}
