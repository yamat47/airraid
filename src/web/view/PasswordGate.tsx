import { type FormEvent, useId, useRef, useState } from "react";
import { recordUsage } from "../usage/usage";
import { type UnlockResult, unlock } from "./api";

type PasswordGateProps = {
  readonly token: string;
  readonly onUnlocked: () => void;
};

type GateState =
  | { readonly status: "idle" }
  | { readonly status: "checking" }
  | { readonly status: "rejected"; readonly reason: Exclude<UnlockResult, "unlocked"> };

function describeRejection(reason: Exclude<UnlockResult, "unlocked">): string {
  switch (reason) {
    case "wrong-password":
      return "That password isn't right. Try again.";
    case "too-many-attempts":
      return "Too many attempts. Wait 10 minutes, then try again.";
    case "gone":
      return "This link doesn't work. Ask whoever sent it to you for a new one.";
    case "failed":
      return "Couldn't check the password. Check your connection and try again.";
    default: {
      const exhaustive: never = reason;
      return exhaustive;
    }
  }
}

// The one field a viewer sees before a password-protected playbook. A correct password sets the
// unlock cookie (docs/design.md, "The view page"), and the page fetches the snapshot again.
export function PasswordGate({ token, onUnlocked }: PasswordGateProps) {
  const passwordId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<GateState>({ status: "idle" });

  // A wrong password is cleared rather than left in the field: the characters are hidden, so
  // there is nothing to correct in place. The focus comes back to the field either way, since the
  // button that had it is disabled while the answer is out.
  const reject = (reason: Exclude<UnlockResult, "unlocked">) => {
    recordUsage({ name: "view_unlock_refused", reason });
    setState({ status: "rejected", reason });
    if (reason === "wrong-password") setPassword("");
    inputRef.current?.focus();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState({ status: "checking" });
    unlock(token, password)
      .then((result) => {
        if (result === "unlocked") {
          recordUsage({ name: "view_unlocked" });
          onUnlocked();
          return;
        }
        reject(result);
      })
      .catch(() => reject("failed"));
  };

  return (
    <main className="view-gate">
      <form className="view-gate-form" onSubmit={submit}>
        <h1>This playbook has a password</h1>
        <p>
          Whoever sent you the link has the password. You only need to enter it once in this
          browser.
        </p>
        <label htmlFor={passwordId}>Password</label>
        <input
          ref={inputRef}
          id={passwordId}
          // biome-ignore lint/a11y/noAutofocus: the field is the only control on the screen
          autoFocus
          type="password"
          value={password}
          autoComplete="current-password"
          autoCapitalize="off"
          required
          aria-describedby={state.status === "rejected" ? errorId : undefined}
          aria-invalid={state.status === "rejected" && state.reason === "wrong-password"}
          onChange={(event) => setPassword(event.target.value)}
        />
        {state.status === "rejected" && (
          <p id={errorId} className="view-gate-error" role="alert">
            {describeRejection(state.reason)}
          </p>
        )}
        <button type="submit" className="view-button" disabled={state.status === "checking"}>
          Open the playbook
        </button>
      </form>
    </main>
  );
}
