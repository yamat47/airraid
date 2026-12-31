import { Link, NavLink } from "react-router";
import { AccountMenu, initialOf } from "./AccountMenu";
import { useProfile } from "./profile/ProfileContext";
import { BookIcon, ChevronDownIcon, SettingsIcon } from "./ui/icons";
import { usePopover } from "./ui/usePopover";

// What a page that is not about one playbook (the list, Settings) has in place of the bar: where
// the coach can go, and their account at its foot. In a narrow window it lies down as a bar, so
// it carries the bar's class too.
export function AppSidebar() {
  const { profile } = useProfile();
  const menu = usePopover({ align: "end" });

  return (
    <header className="app-header app-sidebar">
      <Link to="/playbooks" className="app-header-brand">
        AirRaid
      </Link>
      <nav className="sidebar-nav" aria-label="Main">
        <NavLink to="/playbooks" className="sidebar-link">
          <BookIcon />
          Playbooks
        </NavLink>
        <NavLink to="/profile" className="sidebar-link">
          <SettingsIcon />
          Settings
        </NavLink>
      </nav>
      <button
        type="button"
        className="avatar-button sidebar-account"
        aria-label="Account"
        title={`${profile.name} (@${profile.handle})`}
        {...menu.triggerProps}
      >
        <span className="avatar" aria-hidden="true">
          {initialOf(profile.name)}
        </span>
        <span className="sidebar-account-name" aria-hidden="true">
          {profile.name}
        </span>
        <ChevronDownIcon />
      </button>
      <AccountMenu menu={menu} />
    </header>
  );
}
