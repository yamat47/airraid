import { type FormEvent, useId, useRef, useState } from "react";
import { LanguageSwitch } from "../i18n/LanguageSwitch";
import { useMessages } from "../i18n/LocaleProvider";
import { type UnlockResult, unlock } from "./api";
import { viewMessages } from "./messages";

type PasswordGateProps = {
  readonly token: string;
  readonly onUnlocked: () => void;
};

type GateState =
  | { readonly status: "idle" }
  | { readonly status: "checking" }
  | { readonly status: "rejected"; readonly reason: Exclude<UnlockResult, "unlocked"> };

// The one field a player sees before a password-protected playbook. A correct password sets the
// unlock cookie (docs/design.md, "The view page"), and the page fetches the snapshot again.
export function PasswordGate({ token, onUnlocked }: PasswordGateProps) {
  const messages = useMessages(viewMessages).gate;
  const passwordId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<GateState>({ status: "idle" });

  // A wrong password is cleared rather than left in the field: the characters are hidden, so
  // there is nothing to correct in place. The focus comes back to the field either way, since the
  // button that had it is disabled while the answer is out.
  const reject = (reason: Exclude<UnlockResult, "unlocked">) => {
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
        <h1>{messages.heading}</h1>
        <p>{messages.body}</p>
        <label htmlFor={passwordId}>{messages.password}</label>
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
            {messages.rejection[state.reason]}
          </p>
        )}
        <button type="submit" className="view-button" disabled={state.status === "checking"}>
          {messages.open}
        </button>
        <LanguageSwitch />
      </form>
    </main>
  );
}
