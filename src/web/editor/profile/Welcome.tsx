import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import type { Profile } from "../../../shared/api";
import { recordUsage, thenRecord } from "../../usage/usage";
import { useDocumentTitle } from "../../useDocumentTitle";
import { ApiError, getHandleSuggestions, getProfile, updateProfile } from "../api";
import { authClient } from "../auth-client";
import { HandleChoices, type HandleSuggestions } from "./HandleChoices";
import { NameField } from "./NameField";

type WelcomeProps = {
  readonly profile: Profile;
  readonly onSaved: (profile: Profile) => void;
};

type SubmitState =
  | { readonly status: "idle" }
  | { readonly status: "saving" }
  | { readonly status: "taken"; readonly handle: string }
  | { readonly status: "failed" };

async function readSuggestions(signal?: AbortSignal): Promise<HandleSuggestions> {
  try {
    const { handles } = await getHandleSuggestions(signal);
    return handles.length > 0 ? { status: "ready", handles } : { status: "failed" };
  } catch {
    return { status: "failed" };
  }
}

// The one screen between the first sign-in and everything else: the user ID and the name the other
// users will see. The user ID is picked from a few, so nobody has to think one up, and the name
// starts as the one Google gave, as a suggestion to keep or replace.
// The account exists from the Google callback on, so someone who goes no further can delete it here.
export function Welcome({ profile, onSaved }: WelcomeProps) {
  useDocumentTitle("Welcome");
  const [suggestions, setSuggestions] = useState<HandleSuggestions>({ status: "loading" });
  const [chosen, setChosen] = useState<string | null>(null);
  const [name, setName] = useState(profile.name);
  const [state, setState] = useState<SubmitState>({ status: "idle" });

  useEffect(() => {
    recordUsage({ name: "sign_up_started" });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void readSuggestions(controller.signal).then((read) => {
      if (!controller.signal.aborted) setSuggestions(read);
    });
    return () => controller.abort();
  }, []);

  const shuffle = () => {
    setChosen(null);
    setSuggestions({ status: "loading" });
    void readSuggestions().then(setSuggestions);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (chosen === null) return;
    setState({ status: "saving" });
    updateProfile({ handle: chosen, name })
      .then(thenRecord({ name: "sign_up", method: "google" }))
      .catch((error: unknown) => {
        // The account got its user ID elsewhere, in another tab or by a request whose answer was
        // lost. No other ID will be taken, so the screen goes on with the one the account has.
        if (error instanceof ApiError && error.code === "handle_not_changeable") {
          return getProfile();
        }
        throw error;
      })
      .then(({ profile: saved }) => onSaved(saved))
      .catch((error: unknown) => {
        // Another user chose it between the offer and the click, so the offer is stale.
        if (error instanceof ApiError && error.code === "handle_taken") {
          setState({ status: "taken", handle: chosen });
          shuffle();
        } else {
          setState({ status: "failed" });
        }
      });
  };

  // What Continue waits for, said beside it: a button that cannot be pressed gives no reason.
  const missing =
    chosen === null
      ? suggestions.status === "ready"
        ? "Choose a user ID to continue."
        : null
      : name.trim() === ""
        ? "Enter your name to continue."
        : null;

  return (
    <main className="welcome">
      <div className="welcome-card">
        <p className="wordmark">AirRaid</p>
        <h1>Welcome</h1>
        <p className="muted">Choose how others will see you.</p>
        <form className="form" onSubmit={submit}>
          <div className="field">
            <HandleChoices
              suggestions={suggestions}
              chosen={chosen}
              onChoose={(handle) => {
                setChosen(handle);
                setState({ status: "idle" });
              }}
              onShuffle={() => {
                // What the last try said goes with the choice it was about, as it does when
                // another ID is chosen, and the line beside Continue is free for what it waits for.
                setState({ status: "idle" });
                shuffle();
              }}
            />
            {state.status === "taken" && (
              <p className="field-error" role="alert">
                @{state.handle} was just taken. Choose another.
              </p>
            )}
            <p className="field-hint">You can't change your user ID later.</p>
          </div>
          <NameField
            value={name}
            hint="You can change your name later in Settings."
            onChange={(next) => {
              setName(next);
              setState({ status: "idle" });
            }}
          />
          <div className="form-actions">
            <button
              type="submit"
              className="button button-primary"
              disabled={chosen === null || name.trim() === "" || state.status === "saving"}
            >
              Continue
            </button>
            <span className="form-status" role="status">
              {state.status === "failed" ? (
                <span className="field-error">Couldn't save your profile. Try again.</span>
              ) : (
                missing !== null && <span className="muted">{missing}</span>
              )}
            </span>
          </div>
        </form>
        <p className="welcome-account muted">
          Signed in as {profile.email}.{" "}
          <button type="button" className="link-button" onClick={() => void authClient.signOut()}>
            Sign out
          </button>{" "}
          or{" "}
          <Link to="/profile/delete" className="link-button">
            delete your account
          </Link>
        </p>
      </div>
    </main>
  );
}
