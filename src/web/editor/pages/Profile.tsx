import { Link } from "react-router";
import { useDocumentTitle } from "../../useDocumentTitle";
import { AppSidebar } from "../AppSidebar";
import { useProfile } from "../profile/ProfileContext";
import { ProfileForm } from "../profile/ProfileForm";

const PROVIDER_NAMES: Readonly<Record<string, string>> = { google: "Google" };

// /profile: the signed-in user's own user ID and name, and how they sign in. The email belongs to
// the sign-in and is shown here only; other members see the name and the user ID.
export function Profile() {
  useDocumentTitle("Settings");
  const { profile, setProfile } = useProfile();

  return (
    <>
      <AppSidebar />
      <main className="page page-narrow">
        <h1>Settings</h1>
        <ProfileForm profile={profile} onSaved={setProfile} />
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
          <Link to="/profile/delete" className="button button-small button-danger">
            Delete account
          </Link>
        </section>
      </main>
    </>
  );
}
