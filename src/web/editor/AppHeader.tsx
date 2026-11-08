import { Link } from "react-router";
import { authClient } from "./auth-client";

type AppHeaderProps = {
  readonly userName: string;
};

export function AppHeader({ userName }: AppHeaderProps) {
  // Signing out clears the session store; RequireSession then sends the page back to /.
  const signOut = () => {
    void authClient.signOut();
  };

  return (
    <header className="app-header">
      <Link to="/playbooks" className="app-header-brand">
        Airraid
      </Link>
      <div className="app-header-user">
        <span>{userName}</span>
        <button type="button" className="button button-small" onClick={signOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
