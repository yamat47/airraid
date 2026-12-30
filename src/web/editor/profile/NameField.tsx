import { useId } from "react";
import { USER_NAME_MAX_LENGTH } from "../../../shared/api";

type NameFieldProps = {
  readonly value: string;
  readonly onChange: (name: string) => void;
  /** A note under the field. */
  readonly hint?: string;
};

// The name other coaches see, asked for on the welcome screen and changed on the profile page.
export function NameField({ value, onChange, hint }: NameFieldProps) {
  const id = useId();
  const hintId = useId();

  return (
    <div className="field">
      <label htmlFor={id}>Name</label>
      <input
        id={id}
        value={value}
        required
        maxLength={USER_NAME_MAX_LENGTH}
        autoComplete="name"
        aria-describedby={hint === undefined ? undefined : hintId}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint !== undefined && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}
