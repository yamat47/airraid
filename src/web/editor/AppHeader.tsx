import { Link } from "react-router";
import { authClient } from "./auth-client";
import { useProfile } from "./profile/ProfileContext";
import { usePopover } from "./ui/usePopover";

// The first character of the name, which can be a kanji or an emoji as well as a letter.
function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

export function AppHeader() {
  const { profile } = useProfile();
  const menu = usePopover({ align: "end" });

  // Signing out clears the session store; RequireSession then sends the page back to /.
  const signOut = () => {
    void authClient.signOut();
  };

  return (
    <header className="app-header">
      <Link to="/playbooks" className="app-header-brand">
        Airraid
      </Link>
      <button
        type="button"
        className="avatar-button"
        aria-label="Account"
        title={`${profile.name} (@${profile.handle})`}
        {...menu.triggerProps}
      >
        <span className="avatar" aria-hidden="true">
          {initialOf(profile.name)}
        </span>
      </button>
      <div className="popover menu" {...menu.popoverProps}>
        <p className="menu-heading">
          <span className="menu-name">{profile.name}</span>
          <span className="muted">@{profile.handle}</span>
        </p>
        <Link className="menu-item" to="/profile" onClick={menu.close}>
          Profile
        </Link>
        <button type="button" className="menu-item" onClick={signOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
