import { useState } from "react";
import { Link } from "react-router";
import { authClient } from "./auth-client";
import { CONTACT_EMAIL } from "./legal/operator";
import { useProfile } from "./profile/ProfileContext";
import type { Popover } from "./ui/usePopover";

// The operator's address, on the screen and copied by a click. It is not a mailto link: many
// coaches have no mail program behind one, and in Edit the browser treats following one as
// leaving the page, and asks about unsaved changes in its own words.
function ContactAddress() {
  const [isCopied, setIsCopied] = useState(false);

  // A browser that refuses the clipboard leaves the address on the screen to be selected.
  const copy = () => {
    navigator.clipboard
      .writeText(CONTACT_EMAIL)
      .then(() => setIsCopied(true))
      .catch(() => {});
  };

  return (
    <button type="button" className="menu-item" onClick={copy}>
      {isCopied ? "Copied" : "Copy contact email"}
      <span className="menu-item-note">{CONTACT_EMAIL}</span>
    </button>
  );
}

// The first character of the name, which can be a kanji or an emoji as well as a letter.
export function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

type AccountMenuProps = {
  /** The popover of the button that opens the menu, which the bar and the sidebar each draw. */
  readonly menu: Popover;
};

// What the account's button opens: who is signed in, their settings, the terms, where to write,
// and the way out.
export function AccountMenu({ menu }: AccountMenuProps) {
  const { profile } = useProfile();

  // Signing out clears the session store; RequireSession then sends the page back to /.
  const signOut = () => {
    void authClient.signOut();
  };

  return (
    <div className="popover menu" {...menu.popoverProps}>
      <p className="menu-heading">
        <span className="menu-name">{profile.name}</span>
        <span className="muted">@{profile.handle}</span>
      </p>
      <Link className="menu-item" to="/profile" onClick={menu.close}>
        Settings
      </Link>
      {/* The terms and the privacy policy are at the foot of the landing page, which a
          signed-in coach is sent past. With them is where to write when something is wrong. */}
      <Link className="menu-item menu-item-first" to="/terms" onClick={menu.close}>
        Terms of use
      </Link>
      <Link className="menu-item" to="/privacy" onClick={menu.close}>
        Privacy policy
      </Link>
      {/* Mounted while the menu is open, so that each opening starts without "Copied". */}
      {menu.isOpen && <ContactAddress />}
      <button type="button" className="menu-item menu-item-first" onClick={signOut}>
        Sign out
      </button>
    </div>
  );
}
