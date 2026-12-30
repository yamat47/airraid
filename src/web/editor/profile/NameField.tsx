import { useId } from "react";
import { USER_NAME_MAX_LENGTH } from "../../../shared/api";

type NameFieldProps = {
  readonly value: string;
  readonly onChange: (name: string) => void;
};

// The name other coaches see, asked for on the welcome screen and changed on the profile page.
export function NameField({ value, onChange }: NameFieldProps) {
  const id = useId();

  return (
    <div className="field">
      <label htmlFor={id}>Name</label>
      <input
        id={id}
        value={value}
        required
        maxLength={USER_NAME_MAX_LENGTH}
        autoComplete="name"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
