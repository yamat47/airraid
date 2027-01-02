import { type ReactNode, useEffect, useState } from "react";
import type { Profile } from "../../../shared/api";
import { PageLoading } from "../../PageLoading";
import { getProfile } from "../api";
import { type ChosenProfile, ProfileContext } from "./ProfileContext";
import { TermsAgreement } from "./TermsAgreement";
import { Welcome } from "./Welcome";

type GateState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly profile: Profile };

function hasChosenHandle(profile: Profile): profile is ChosenProfile {
  return profile.handle !== null;
}

// What a signed-in user passes before any page: the profile is read, and a user who has not chosen
// a user ID yet gets the welcome screen in place of the page. It is shown here and not behind a
// redirect, so the address they came for (a playbook, an invite link) is still there afterwards.
// A user who has a user ID and has not agreed to the terms in force is asked to, the same way.
export function ProfileGate({ children }: { readonly children: ReactNode }) {
  const [state, setState] = useState<GateState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getProfile(controller.signal)
      .then(({ profile }) => setState({ status: "ready", profile }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "error") {
    return (
      <main className="page">
        <p className="notice notice-error">Couldn't load your profile. Reload the page.</p>
      </main>
    );
  }

  const { profile } = state;
  const setProfile = (next: Profile) => setState({ status: "ready", profile: next });
  if (!hasChosenHandle(profile)) return <Welcome profile={profile} onSaved={setProfile} />;
  if (profile.termsAgreement !== "current") {
    return <TermsAgreement profile={profile} onAgreed={setProfile} />;
  }

  return <ProfileContext value={{ profile, setProfile }}>{children}</ProfileContext>;
}
