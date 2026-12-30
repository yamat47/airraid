import { type FormEvent, useState } from "react";
import type { Profile } from "../../../shared/api";
import { updateProfile } from "../api";
import { NameField } from "./NameField";
import type { ChosenProfile } from "./ProfileContext";

type ProfileFormProps = {
  readonly profile: ChosenProfile;
  readonly onSaved: (profile: Profile) => void;
};

type SubmitState = "idle" | "saving" | "saved" | "failed";

// The profile page's form. The name is the one thing a coach changes about how the others see
// them: the user ID was chosen on the welcome screen and is shown here as it stays.
export function ProfileForm({ profile, onSaved }: ProfileFormProps) {
  const [name, setName] = useState(profile.name);
  const [state, setState] = useState<SubmitState>("idle");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState("saving");
    updateProfile({ name })
      .then(({ profile: saved }) => {
        setState("saved");
        onSaved(saved);
      })
      .catch(() => setState("failed"));
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="field">
        <span className="field-label">User ID</span>
        <span>@{profile.handle}</span>
        <p className="field-hint">Other coaches see it next to your name. It cannot be changed.</p>
      </div>
      <NameField
        value={name}
        onChange={(next) => {
          setName(next);
          setState("idle");
        }}
      />
      <div className="form-actions">
        <button
          type="submit"
          className="button button-small button-primary"
          disabled={state === "saving"}
        >
          Save
        </button>
        <span className="form-status" role="status">
          {state === "saved" && "Saved"}
          {state === "failed" && (
            <span className="field-error">The profile could not be saved. Try again.</span>
          )}
        </span>
      </div>
    </form>
  );
}
