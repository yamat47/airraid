import { Link } from "react-router";
import type { Profile } from "../../../shared/api";
import { authClient } from "../auth-client";
import { ProfileForm } from "./ProfileForm";

type WelcomeProps = {
  readonly profile: Profile;
  readonly onSaved: (profile: Profile) => void;
};

// The one screen between the first sign-in and everything else: the user ID and the name the other
// coaches will see. The name starts as the one Google gave, as a suggestion to keep or replace.
// The account exists from the Google callback on, so someone who goes no further can delete it here.
export function Welcome({ profile, onSaved }: WelcomeProps) {
  return (
    <main className="welcome">
      <div className="welcome-card">
        <p className="wordmark">Airraid</p>
        <h1>Welcome</h1>
        <p className="muted">
          Choose how other coaches see you. Both can be changed later in your profile.
        </p>
        <ProfileForm profile={profile} submitLabel="Continue" onSaved={onSaved} />
        <p className="welcome-account muted">
          Signed in as {profile.email}.{" "}
          <button type="button" className="link-button" onClick={() => void authClient.signOut()}>
            Sign out
          </button>{" "}
          or{" "}
          <Link to="/profile/delete" className="link-button">
            delete the account
          </Link>
        </p>
      </div>
    </main>
  );
}
