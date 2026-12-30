import { useActionState, useId } from "react";
import { useDocumentTitle } from "../../useDocumentTitle";
import { ApiError } from "../api";
import { unlockAdmin } from "./api";

type PassphraseFormProps = {
  readonly onUnlocked: () => void;
};

function messageOf(error: unknown): string {
  if (error instanceof ApiError && error.code === "wrong_password") {
    return "That is not the passphrase.";
  }
  if (error instanceof ApiError && error.code === "too_many_attempts") {
    return "Too many wrong passphrases. Try again in ten minutes.";
  }
  return "The passphrase could not be checked. Try again.";
}

// The second thing the operator's pages ask for, after the sign-in: the passphrase, once an hour.
export function PassphraseForm({ onUnlocked }: PassphraseFormProps) {
  useDocumentTitle("Operator");
  const passphraseId = useId();
  const [failure, submit, isPending] = useActionState(
    async (_previous: string | null, formData: FormData) => {
      const password = formData.get("passphrase");
      if (typeof password !== "string" || password === "") return "Type the passphrase.";
      try {
        await unlockAdmin({ password });
      } catch (error) {
        return messageOf(error);
      }
      onUnlocked();
      return null;
    },
    null,
  );

  return (
    <main className="welcome">
      <div className="welcome-card">
        <p className="wordmark">Airraid</p>
        <h1>Operator</h1>
        <p className="muted">These pages open for an hour at a time.</p>
        <form className="form" action={submit}>
          <div className="field">
            <label htmlFor={passphraseId}>Passphrase</label>
            <input
              id={passphraseId}
              name="passphrase"
              type="password"
              autoComplete="current-password"
              required
            />
            {failure !== null && (
              <p className="field-error" role="alert">
                {failure}
              </p>
            )}
          </div>
          <div className="form-actions">
            <button
              type="submit"
              className="button button-small button-primary"
              disabled={isPending}
            >
              Unlock
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
