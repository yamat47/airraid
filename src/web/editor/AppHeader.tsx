import type { ReactNode } from "react";
import { Link } from "react-router";
import { AccountMenu, initialOf } from "./AccountMenu";
import { usePlaybookPlace } from "./playbook/place";
import { useProfile } from "./profile/ProfileContext";
import { usePopover } from "./ui/usePopover";

type AppHeaderProps = {
  /** What the page is about, after the wordmark: the open playbook. */
  readonly breadcrumb?: ReactNode;
  /** The page's own status and actions, before the account menu. */
  readonly children?: ReactNode;
  /** The actions are many, so the row keeps to one line on a phone (the page of a playbook). */
  readonly isCrowded?: boolean;
};

// The one row above a page about one playbook: where the user is, what the page offers, and their
// account. A page renders it itself, so the row carries that page's own controls and no second
// toolbar is needed under it. The list and Settings have the sidebar instead (AppSidebar). Under
// the row is the band of the place the playbook is in, where it has one.
export function AppHeader({ breadcrumb, children, isCrowded = false }: AppHeaderProps) {
  const place = usePlaybookPlace();

  return (
    <>
      <header className={isCrowded ? "app-header app-header-crowded" : "app-header"}>
        <nav className="app-header-path" aria-label="Breadcrumb">
          {place.isSignedIn ? (
            <Link to="/playbooks" className="app-header-brand" aria-label="AirRaid, all playbooks">
              AirRaid
            </Link>
          ) : (
            // Out of the place, so a load and not the router: the home page is the editor's.
            <a href="/" className="app-header-brand" aria-label="AirRaid, home">
              AirRaid
            </a>
          )}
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
        {place.isSignedIn && <AccountButton />}
      </header>
      {place.band}
    </>
  );
}

function AccountButton() {
  const { profile } = useProfile();
  const menu = usePopover({ align: "end" });

  return (
    <>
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
      <AccountMenu menu={menu} />
    </>
  );
}
