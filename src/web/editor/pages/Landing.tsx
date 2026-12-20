import { Navigate } from "react-router";
import { authClient } from "../auth-client";
import { SiteFooter } from "../SiteFooter";
import { LandingDiagram } from "./LandingDiagram";

export function Landing() {
  const { data: session, isPending } = authClient.useSession();

  if (session !== null && !isPending) return <Navigate to="/playbooks" replace />;

  // Google sends the browser back to /api/auth/callback/google, and Better Auth then redirects to
  // callbackURL.
  const signIn = () => {
    void authClient.signIn.social({ provider: "google", callbackURL: "/playbooks" });
  };

  return (
    <div className="home">
      <header className="home-hero">
        <div className="home-hero-inner">
          <div className="home-topbar">
            <span className="wordmark">Airraid</span>
            <button
              type="button"
              className="button button-small"
              onClick={signIn}
              disabled={isPending}
            >
              Sign in
            </button>
          </div>
          <div className="home-hero-grid">
            <div>
              <h1>
                Draw the plays once.
                <br />
                Hand them to the whole team.
              </h1>
              <p className="home-lede">
                Airraid is a playbook for American football coaches. Draw plays in the browser, keep
                them in a playbook with the other coaches, and give the players a link or a PDF.
              </p>
              <div className="home-cta">
                <button
                  type="button"
                  className="button button-primary button-large"
                  onClick={signIn}
                  disabled={isPending}
                >
                  Sign in with Google
                </button>
                <p className="home-cta-note">
                  Coaches sign in with Google. Players open a link and need no account.
                </p>
              </div>
            </div>
            <LandingDiagram />
          </div>
        </div>
      </header>

      <main className="home-points">
        <section>
          <h2>Draw plays in the browser</h2>
          <p>
            Formations, routes, blocks, and motion on a field drawn to scale, with the line of
            scrimmage where you want it. Each play carries a title and a note for the assignments,
            and edits are saved as you make them.
          </p>
        </section>
        <section>
          <h2>Keep them in a playbook with your staff</h2>
          <p>
            A playbook is yours, and the coaches you invite by link edit it with you: the
            coordinator drafts the week, a position coach fixes the plays of their group. When two
            coaches save the same play, both versions are kept.
          </p>
        </section>
        <section>
          <h2>Hand it to the team as a link or a PDF</h2>
          <p>
            Players open the link on a phone, tap through the plays, and read the note under each
            one. The same link prints as one play per page for the binder. Put a password on the
            link, and revoke it when the season is over.
          </p>
        </section>
        <section>
          <h2>Drafts never reach the players</h2>
          <p>
            Publish when the plays are ready. Until then the link shows the version you published
            before, so you can work on the playbook all week without a player seeing it half done.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
