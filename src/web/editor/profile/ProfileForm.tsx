import { type FormEvent, useId, useState } from "react";
import {
  type Profile,
  USER_HANDLE_MAX_LENGTH,
  USER_HANDLE_MIN_LENGTH,
  USER_NAME_MAX_LENGTH,
} from "../../../shared/api";
import { ApiError, updateProfile } from "../api";

type ProfileFormProps = {
  readonly profile: Profile;
  readonly submitLabel: string;
  readonly onSaved: (profile: Profile) => void;
};

type SubmitState =
  | { readonly status: "idle" }
  | { readonly status: "saving" }
  | { readonly status: "saved" }
  | { readonly status: "taken"; readonly handle: string }
  | { readonly status: "failed" };

// The user ID and the name, as one form: the welcome screen asks for both, and the profile page
// changes both. The ID is lowercased while it is typed, since two IDs must not differ by case alone.
export function ProfileForm({ profile, submitLabel, onSaved }: ProfileFormProps) {
  const handleId = useId();
  const handleHintId = useId();
  const nameId = useId();
  const [handle, setHandle] = useState(profile.handle ?? "");
  const [name, setName] = useState(profile.name);
  const [state, setState] = useState<SubmitState>({ status: "idle" });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState({ status: "saving" });
    updateProfile({ handle, name })
      .then(({ profile: saved }) => {
        setState({ status: "saved" });
        onSaved(saved);
      })
      .catch((error: unknown) => {
        const isTaken = error instanceof ApiError && error.code === "handle_taken";
        setState(isTaken ? { status: "taken", handle } : { status: "failed" });
      });
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="field">
        <label htmlFor={handleId}>User ID</label>
        <input
          id={handleId}
          value={handle}
          required
          minLength={USER_HANDLE_MIN_LENGTH}
          maxLength={USER_HANDLE_MAX_LENGTH}
          // USER_HANDLE_PATTERN as the attribute needs it: a browser compiles `pattern` with the
          // `v` flag, under which a hyphen inside a class has to be escaped.
          pattern="[a-z0-9][a-z0-9_\-]*"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-describedby={handleHintId}
          onChange={(event) => {
            setHandle(event.target.value.toLowerCase());
            setState({ status: "idle" });
          }}
        />
        <p id={handleHintId} className="field-hint">
          Lowercase letters, digits, hyphens and underscores, {USER_HANDLE_MIN_LENGTH} to{" "}
          {USER_HANDLE_MAX_LENGTH} characters. Other coaches see it as @{handle || "your-id"}.
        </p>
        {state.status === "taken" && (
          <p className="field-error" role="alert">
            @{state.handle} is taken. Choose another one.
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor={nameId}>Name</label>
        <input
          id={nameId}
          value={name}
          required
          maxLength={USER_NAME_MAX_LENGTH}
          autoComplete="name"
          onChange={(event) => {
            setName(event.target.value);
            setState({ status: "idle" });
          }}
        />
      </div>
      <div className="form-actions">
        <button
          type="submit"
          className="button button-small button-primary"
          disabled={state.status === "saving"}
        >
          {submitLabel}
        </button>
        <span className="form-status" role="status">
          {state.status === "saved" && "Saved"}
          {state.status === "failed" && (
            <span className="field-error">The profile could not be saved. Try again.</span>
          )}
        </span>
      </div>
    </form>
  );
}
