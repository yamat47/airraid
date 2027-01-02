import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import type { Profile } from "../../../shared/api";
import { TERMS_VERSION } from "../../../shared/terms";
import { useDocumentTitle } from "../../useDocumentTitle";
import { ApiError, agreeToTerms } from "../api";
import { authClient } from "../auth-client";
import { TermsCheck } from "./TermsCheck";

type TermsAgreementProps = {
  readonly profile: Profile;
  readonly onAgreed: (profile: Profile) => void;
};

type SubmitState = "idle" | "saving" | "changed" | "failed";

// What an account that has not agreed to the terms in force gets in place of its pages: one from
// before the agreement was asked for, and every account after the terms changed. A new account
// agrees on the welcome screen and never sees this one. It is shown in place of the page and not
// behind a redirect, like the welcome screen, so the address the user came for is still there
// afterwards. Someone who does not agree can sign out or delete the account from here.
export function TermsAgreement({ profile, onAgreed }: TermsAgreementProps) {
  const hasChanged = profile.termsAgreement === "earlier";
  const title = hasChanged ? "Updated terms" : "Terms of use";
  useDocumentTitle(title);
  const [isChecked, setIsChecked] = useState(false);
  const [state, setState] = useState<SubmitState>("idle");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState("saving");
    agreeToTerms(TERMS_VERSION)
      .then(({ profile: saved }) => onAgreed(saved))
      .catch((error: unknown) => {
        setState(
          error instanceof ApiError && error.code === "terms_changed" ? "changed" : "failed",
        );
      });
  };

  return (
    <main className="welcome">
      <div className="welcome-card">
        <p className="wordmark">AirRaid</p>
        <h1>{title}</h1>
        <p className="muted">
          {hasChanged
            ? `The terms of use and the privacy policy changed on ${TERMS_VERSION.replaceAll("-", "/")}. Read them and agree to go on.`
            : "Read the terms of use and the privacy policy, and agree to go on."}
        </p>
        <form className="form" onSubmit={submit}>
          <TermsCheck
            isChecked={isChecked}
            onChange={(next) => {
              setIsChecked(next);
              setState("idle");
            }}
          />
          <div className="form-actions">
            <button
              type="submit"
              className="button button-primary"
              disabled={!isChecked || state === "saving"}
            >
              Continue
            </button>
            <span className="form-status" role="status">
              <TermsStatus state={state} isChecked={isChecked} />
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

function TermsStatus({
  state,
  isChecked,
}: {
  readonly state: SubmitState;
  readonly isChecked: boolean;
}) {
  if (state === "changed") {
    return <span className="field-error">{TERMS_CHANGED}</span>;
  }
  if (state === "failed") {
    return <span className="field-error">Couldn't save your answer. Try again.</span>;
  }
  return isChecked ? null : <span className="muted">{AGREE_TO_CONTINUE}</span>;
}

/** What Continue waits for while the box is not ticked. */
export const AGREE_TO_CONTINUE = "Agree to the terms to continue.";

/** Said when the terms changed while the screen that asks for the agreement was open. */
export const TERMS_CHANGED = "The terms just changed. Reload the page to read them.";
