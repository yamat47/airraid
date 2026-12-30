import { Navigate, useLocation } from "react-router";
import { useDocumentTitle } from "../../useDocumentTitle";
import { authClient } from "../auth-client";
import { SiteFooter } from "../SiteFooter";
import { GoogleSignInButton } from "../ui/GoogleSignInButton";
import { LandingDiagram } from "./LandingDiagram";

/** What a redirect to the landing page carries in the location's state. */
export type LandingState = {
  /** The address a signed-out visitor asked for, behind the session (RequireSession). */
  readonly askedFor: string;
};

// The state of a location is whatever the history entry holds, so it is read as unknown. Only a
// path on this site is taken, and only one Better Auth accepts as callbackURL: it refuses the
// sign-in over any other, and the button would do nothing. That leaves out a backslash, which a
// mangled link can carry in its query or hash (a browser encodes the control characters Better
// Auth also refuses). Such an address gives way to the list.
function readAskedFor(state: unknown): string | null {
  if (typeof state !== "object" || state === null || !("askedFor" in state)) return null;
  const { askedFor } = state;
  if (typeof askedFor !== "string") return null;
  const isOwnPath = askedFor.startsWith("/") && !askedFor.startsWith("//");
  return isOwnPath && !askedFor.includes("\\") ? askedFor : null;
}

export function Landing() {
  useDocumentTitle("Playbooks for American football coaches");
  const { data: session, isPending } = authClient.useSession();
  const location = useLocation();

  if (session !== null && !isPending) return <Navigate to="/playbooks" replace />;

  // Google sends the browser back to /api/auth/callback/google, and Better Auth then redirects to
  // callbackURL: the page the visitor asked for before they were sent here, or the list.
  const signIn = () => {
    void authClient.signIn.social({
      provider: "google",
      callbackURL: readAskedFor(location.state) ?? "/playbooks",
    });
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
                Airraid is a playbook app for American football coaches. Draw your plays, build the
                playbook with your staff, and send it to your players as a link or a PDF.
              </p>
              <div className="home-cta">
                <GoogleSignInButton size="large" isDisabled={isPending} onClick={signIn} />
                <p className="home-cta-note">
                  Coaches sign in with Google. Players just open the link. No account needed.
                </p>
              </div>
            </div>
            <LandingDiagram />
          </div>
        </div>
      </header>

      <main className="home-points">
        <section>
          <h2>Draw plays in your browser</h2>
          <p>
            Draw formations, routes, blocks, and motion on a true-to-scale field, with the line of
            scrimmage where you want it. Give each play a title and notes for the assignments. Your
            work saves as you go.
          </p>
        </section>
        <section>
          <h2>Build the playbook with your staff</h2>
          <p>
            Invite your coaches with a link and work in the same playbook. The coordinator drafts
            the week's plays, and each position coach cleans up the ones for their group. If two
            coaches change the same play at once, Airraid keeps both versions.
          </p>
        </section>
        <section>
          <h2>Send it as a link or a PDF</h2>
          <p>
            Players open the link on their phones and flip through the plays, each with its notes.
            For the binder, the same link prints one play per page. You can put a password on the
            link and turn it off when the season is over.
          </p>
        </section>
        <section>
          <h2>Players only see what you publish</h2>
          <p>
            Work on the playbook all week. Players keep seeing the last version you published until
            you publish again, so nobody sees a play half drawn.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
