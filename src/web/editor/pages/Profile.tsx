import { useState } from "react";
import { AppHeader } from "../AppHeader";
import { DeleteAccountDialog } from "../profile/DeleteAccountDialog";
import { useProfile } from "../profile/ProfileContext";
import { ProfileForm } from "../profile/ProfileForm";

const PROVIDER_NAMES: Readonly<Record<string, string>> = { google: "Google" };

// /profile: the signed-in user's own user ID and name, and how they sign in. The email belongs to
// the sign-in and is shown here only; other coaches see the name and the user ID.
export function Profile() {
  const { profile, setProfile } = useProfile();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <AppHeader />
      <main className="page page-narrow">
        <h1>Profile</h1>
        <ProfileForm profile={profile} submitLabel="Save" onSaved={setProfile} />
        <section className="page-section">
          <h2>Sign-in</h2>
          <ul className="plain-list">
            {profile.providers.map((provider) => (
              <li key={provider}>
                {PROVIDER_NAMES[provider] ?? provider}{" "}
                <span className="muted">{profile.email}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="page-section">
          <h2>Account</h2>
          <button
            type="button"
            className="button button-small button-danger"
            onClick={() => setIsDeleteOpen(true)}
          >
            Delete account
          </button>
        </section>
      </main>
      {isDeleteOpen && (
        <DeleteAccountDialog profile={profile} onClose={() => setIsDeleteOpen(false)} />
      )}
    </>
  );
}
