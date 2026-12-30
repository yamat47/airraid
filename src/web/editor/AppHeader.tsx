import type { ReactNode } from "react";
import { Link } from "react-router";
import { authClient } from "./auth-client";
import { useProfile } from "./profile/ProfileContext";
import { usePopover } from "./ui/usePopover";

type AppHeaderProps = {
  /** What the page is about, after the wordmark: the open playbook. */
  readonly breadcrumb?: ReactNode;
  /** The page's own status and actions, before the account menu. */
  readonly children?: ReactNode;
  /** The actions are many, so they go under the title in a window that is not wide (Edit). */
  readonly isCrowded?: boolean;
};

// The first character of the name, which can be a kanji or an emoji as well as a letter.
function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

// The one row above every signed-in page: where the user is, what the page offers, and their
// account. A page renders it itself, so the row carries that page's own controls and no second
// toolbar is needed under it.
export function AppHeader({ breadcrumb, children, isCrowded = false }: AppHeaderProps) {
  const { profile } = useProfile();
  const menu = usePopover({ align: "end" });

  // Signing out clears the session store; RequireSession then sends the page back to /.
  const signOut = () => {
    void authClient.signOut();
  };

  return (
    <header className={isCrowded ? "app-header app-header-crowded" : "app-header"}>
      <nav className="app-header-path" aria-label="Breadcrumb">
        <Link to="/playbooks" className="app-header-brand">
          Airraid
        </Link>
        {breadcrumb !== undefined && (
          <>
            <span className="app-header-separator" aria-hidden="true">
              /
            </span>
            {breadcrumb}
          </>
        )}
      </nav>
      <div className="app-header-actions">{children}</div>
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
