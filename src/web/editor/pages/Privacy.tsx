import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, OPERATOR_NAME } from "../legal/operator";

// Describes what the application does today, nothing more. When the application starts storing or
// sharing something else, this page changes in the same pull request.
export function Privacy() {
  return (
    <LegalPage title="Privacy policy" updatedOn="2026-11-08">
      <p>
        Airraid is run by {OPERATOR_NAME} (the operator). This page says what Airraid stores about
        you, why, and how to have it deleted. It covers coaches, who sign in, and players, who open
        a view link.
      </p>

      <h2>Signing in with Google</h2>
      <p>
        Coaches sign in with a Google account; there is no other way to sign in and no password kept
        by Airraid. Google passes on your name, your email address, the address of your profile
        picture, and the id of your Google account, and Airraid stores them so that it recognizes
        you the next time and can show your name and email address to the other coaches of a
        playbook you share. It also keeps the tokens Google issues during the sign-in, and uses them
        for nothing else: it reads nothing from your Google account. Airraid asks Google for nothing
        beyond this basic profile and never sees your Google password.
      </p>

      <h2>Playbooks and plays</h2>
      <p>
        The playbooks you create, their plays (title, note, and diagram), the list of coaches in
        each playbook, and the images of the plays you publish are stored on Cloudflare: the
        database on D1, the images on R2, both of which the operator asked Cloudflare to place in
        the Asia-Pacific region. The coaches you invite into a playbook see all of it, including the
        names and email addresses of its members.
      </p>

      <h2>View links</h2>
      <p>
        A view link is an unlisted address: anyone who has it can open the published playbook. You
        can put a password on the link, revoke it, or replace it with a new one at any time. Players
        need no account, and Airraid keeps no record of who opened a link. Wrong passwords are
        counted per link for ten minutes to slow down guessing; the count says nothing about who
        tried.
      </p>

      <h2>Cookies</h2>
      <p>
        Airraid sets two cookies, both needed for it to work. The session cookie keeps you signed in
        after Google sends you back. The unlock cookie is set when you enter the password of a view
        link, applies to that link only, and lasts a year so players type the password once per
        browser. There are no analytics cookies, no advertising cookies, and no third-party
        trackers.
      </p>

      <h2>Who else handles the data</h2>
      <p>
        Cloudflare runs the application and stores the data; Google handles the sign-in. Cloudflare
        keeps request logs (such as the IP address and the page requested) for a short time to run
        and protect the service, and the operator reads them only to find faults. Nobody else
        receives the data, and it is never sold or used for advertising.
      </p>

      <h2>Deleting data</h2>
      <p>
        The owner of a playbook deletes it from the playbook list; its plays, its members, and its
        links go with it. The published images of a deleted playbook stay in storage until the
        operator removes them; nothing points at them once the playbook is gone. To delete your
        account and the playbooks you own, write to the operator at the address below.
      </p>

      <h2>Contact</h2>
      <p>
        Questions and requests about your data go to {OPERATOR_NAME} at {CONTACT_EMAIL}. Changes to
        this page carry a new date at the top.
      </p>
    </LegalPage>
  );
}
