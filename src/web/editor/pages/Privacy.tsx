import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, OPERATOR_NAME } from "../legal/operator";

// Describes what the application does today, nothing more. When the application starts storing or
// sharing something else, this page changes in the same pull request.
export function Privacy() {
  return (
    <LegalPage title="Privacy policy" updatedOn="2026-12-31">
      <p>
        Airraid is run by {OPERATOR_NAME} (the operator). This page says what Airraid stores about
        you, why, and how to have it deleted. It covers people who sign in and people who open a
        view link.
      </p>

      <h2>Signing in with Google</h2>
      <p>
        You sign in with a Google account; there is no other way to sign in and no password kept by
        Airraid. Google passes on your name, your email address, the address of your profile
        picture, and the id of your Google account, and Airraid stores them so that it recognizes
        you the next time. It also keeps the tokens Google issues during the sign-in, and uses them
        for nothing else: it reads nothing from your Google account. Airraid asks Google for nothing
        beyond this basic profile and never sees your Google password.
      </p>
      <h2>Your user ID and name</h2>
      <p>
        After the first sign-in you pick a user ID from a few that Airraid offers, and give a name.
        The user ID stays as it is, and the name you can change on your profile page. They are what
        the other people in a playbook see you by. None of them is shown your email address.
      </p>

      <h2>Playbooks and plays</h2>
      <p>
        The playbooks you create, their plays (title, note, tags, and diagram), the list of people
        in each playbook, and the images of the plays you publish are stored on Cloudflare: the
        database on D1, the images on R2, both of which the operator asked Cloudflare to place in
        the Asia-Pacific region. The people you invite as editors see all of it, and those you
        invite as viewers see what is published. Both see the names and user IDs of everyone in the
        playbook.
      </p>
      <p>
        A play says who saved it last and when, which its editors see, and a published playbook says
        who published it, which everyone in the playbook sees. Airraid also keeps a record of what
        was done to a playbook and by whom: publishing, renaming, copying, deleting, and restoring
        it, adding, deleting, and hiding plays and templates, people joining, leaving, and being
        given another role, and changes to its links. The record does not hold what was drawn or
        written. Only the owner of the playbook reads it, and an entry is removed after a year.
      </p>

      <h2>View links</h2>
      <p>
        A view link is an unlisted address: anyone who has it can open the published playbook. You
        can put a password on the link, switch it off, or replace it with a new one at any time.
        Opening it needs no account, and Airraid keeps no record of who opened a link. Wrong
        passwords are counted per link for ten minutes to slow down guessing; the count says nothing
        about who tried.
      </p>

      <h2>What the operator sees</h2>
      <p>
        To answer what you write to the address below, and to act on the terms of use, the operator
        has pages that find an account or a playbook. Of an account they show the name, the user ID,
        the email address, how it signs in, when it was created and last used, and which playbooks
        it is in. Of a playbook they show who is in it, when it was created, changed, and published,
        and whether its links are switched on. They show nothing you wrote into a playbook: not its
        title, and nothing of its plays, templates, or tags. They do not show the address of a link
        either. A playbook is known there by its code, the six letters next to it in your list of
        playbooks, so name a playbook by that code when you write.
      </p>
      <p>
        From those pages the operator can do what you ask for and cannot do yourself: sign an
        account out everywhere, delete an account, make someone else in a playbook its owner, add or
        remove a person, switch a link off, and delete a playbook. The operator can also suspend an
        account or a playbook as the terms of use describe. Each time, the operator writes down the
        reason, and Airraid keeps a record of what was done, when, and why. The record refers to an
        account by an internal identifier, not by its name, user ID, or email address, and to a
        playbook by its code. It stays after the account or the playbook is deleted.
      </p>

      <h2>Cookies</h2>
      <p>
        Airraid sets two cookies, both needed for it to work. The session cookie keeps you signed in
        after Google sends you back. The unlock cookie is set when you enter the password of a view
        link, applies to that link only, and lasts a year so the password is typed once per browser.
        There are no analytics cookies, no advertising cookies, and no third-party trackers.
      </p>

      <h2>Who else handles the data</h2>
      <p>
        Cloudflare runs the application and stores the data; Google handles the sign-in. Cloudflare
        keeps request logs (such as the IP address and the page requested) for a short time to run
        and protect the service, and the operator reads them only to find faults. Amazon Web
        Services relays the traffic between your browser and Cloudflare, and stores the daily backup
        of the database, encrypted, in its Tokyo region. Nobody but these three and Better Stack,
        described below, receives data, and it is never sold or used for advertising.
      </p>

      <h2>Error and performance reports</h2>
      <p>
        When something fails in Airraid, and for a share of the requests, a report goes to Better
        Stack, a monitoring service, so that the operator can find faults and slow pages. A report
        holds the error, the page or request it happened on, how long each step took, and technical
        details such as the language and time zone of the browser. Your name, your email address,
        cookies, passwords, the addresses of view and invite links, and the contents of your plays
        are left out. Your browser sends its reports to Better Stack directly, so Better Stack
        receives your IP address with them, as any site you connect to does. The notices the
        operator gets about errors arrive in Slack.
      </p>

      <h2>Deleting data</h2>
      <p>
        The owner of a playbook deletes it from the playbook list. A deleted playbook is kept for 30
        days, so that its owner can restore it, and nobody else sees it meanwhile; then its plays,
        its members, its links, and the images of its published plays are removed. Its owner can
        also remove it at once. Publishing a playbook again removes the images of the plays it
        replaces. A play you delete is kept for 30 days, so that it can be restored, and is then
        removed; you can also remove it at once. An editor you shared a playbook with can make a
        copy of it that is their own. That copy stays when you delete the playbook, remove them from
        it, or delete your account.
      </p>
      <p>
        You delete your account on your profile page, or on the screen that asks for your user ID
        after the first sign-in. What Airraid stores about you (your name, email address, user ID,
        Google sign-in, and sessions) is deleted at once, and so are the playbooks you own, the ones
        you deleted in the last 30 days included, for the people you shared them with too. A
        playbook you made someone else the owner of before that stays. Plays you drew in other
        people's playbooks stay there, and so does the record of those playbooks; neither names you
        any longer. If you cannot sign in, or your account is suspended, write to the operator at
        the address below.
      </p>
      <p>
        So that the database can be restored after a fault, Cloudflare keeps a history of it, and a
        copy of it is stored every day on Amazon Web Services. What you delete stays in that history
        and in those copies for up to 30 days and is then gone.
      </p>

      <h2>Contact</h2>
      <p>
        Questions and requests about your data go to {OPERATOR_NAME} at {CONTACT_EMAIL}. Changes to
        this page carry a new date at the top.
      </p>
    </LegalPage>
  );
}
