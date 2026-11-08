import { Link } from "react-router";

// The foot of the pages outside the application: the landing page, the privacy policy, the terms.
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="About Airraid">
        <ul className="site-footer-links">
          <li>
            <Link to="/privacy">Privacy policy</Link>
          </li>
          <li>
            <Link to="/terms">Terms of use</Link>
          </li>
          <li>
            <a href="https://github.com/yamat47/playmaker">Playmaker on GitHub</a>
          </li>
        </ul>
      </nav>
      <p className="site-footer-note">
        The diagrams are drawn with Playmaker, an open-source play diagram editor.
      </p>
    </footer>
  );
}
