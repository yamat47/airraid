import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, OPERATOR_NAME } from "../legal/operator";

// Describes what the application does today, nothing more. When the application starts storing or
// sharing something else, this page changes in the same pull request.
export function Privacy() {
  return (
    <LegalPage title="Privacy policy" updatedOn="2027-01-02">
      <p>
        AirRaid is run by {OPERATOR_NAME} (the operator). This page says what AirRaid stores about
        you, why, and how to have it deleted. It covers everyone who opens a page of AirRaid: people
        who sign in, people who open a view link, and people who only look.
      </p>

      <h2>Signing in with Google</h2>
      <p>
        You sign in with a Google account; there is no other way to sign in and no password kept by
        AirRaid. Google passes on your name, your email address, the address of your profile
        picture, and the id of your Google account, and AirRaid stores them so that it recognizes
        you the next time. It also keeps the tokens Google issues during the sign-in, and uses them
        for nothing else: it reads nothing from your Google account. AirRaid asks Google for nothing
        beyond this basic profile and never sees your Google password.
      </p>
      <h2>Your user ID and name</h2>
      <p>
        After the first sign-in you pick a user ID from a few that AirRaid offers, and give a name.
        The user ID stays as it is, and the name you can change on your profile page. They are what
        the other people in a playbook see you by. None of them is shown your email address.
      </p>

      <h2>Playbooks and plays</h2>
      <p>
        The playbooks you create, their plays (title, note, tags, and diagram), the list of people
        in each playbook, and the images of the plays you publish are stored on Cloudflare: the
        database on D1, the images on R2, both of which the operator asked Cloudflare to place in
        the Asia-Pacific region. The people you invite into a playbook see all of it, including the
        names and user IDs of everyone in it.
      </p>
      <p>
        A play says who saved it last and when, and a published playbook says who published it;
        everyone in the playbook sees both. AirRaid also keeps a record of what was done to a
        playbook and by whom: publishing, renaming, copying, deleting, and restoring it, adding,
        deleting, and hiding plays and templates, people joining, leaving, and being removed, and
        changes to its links. The record does not hold what was drawn or written. It is on no screen
        of AirRaid. When the owner of a playbook asks what was done to it, the operator reads its
        record to answer, and sees there the titles its plays and templates had. An entry is removed
        after a year.
      </p>

      <h2>View links</h2>
      <p>
        A view link is an unlisted address: anyone who has it can open the published playbook. You
        can put a password on the link, switch it off, or replace it with a new one at any time.
        Opening it needs no account, and nothing AirRaid keeps says who opened a link. How the page
        behind it is used is recorded as "How AirRaid is used" below describes, without the address
        of the link. Wrong passwords are counted per link for ten minutes to slow down guessing; the
        count says nothing about who tried.
      </p>

      <h2>Play links</h2>
      <p>
        The owner of a playbook can turn on a play link for one published play. It is an unlisted
        address like a view link, without a password: anyone who has it sees that play (the diagram,
        the title, the tags, and the note) and nothing else of the playbook, and the page asks
        search engines to leave it out. The page names nobody. A service the link is posted to, such
        as X or LINE, reads the page and its picture to show a preview. Turning the link off,
        publishing the playbook without the play, or deleting the playbook takes the page down; what
        a service copied before that is theirs to remove. How the page is used is recorded as "How
        AirRaid is used" below describes, without the address of the link.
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
        reason, and AirRaid keeps a record of what was done, when, and why. The record refers to an
        account by an internal identifier, not by its name, user ID, or email address, and to a
        playbook by its code. It stays after the account or the playbook is deleted.
      </p>

      <h2>How AirRaid is used</h2>
      <p>
        To find where people get stuck, AirRaid records how its pages are used with Google
        Analytics, a service of Google. A record says which kind of page was open (the landing page,
        the list of playbooks, Edit, a view link), which button or link was clicked, whether clicks
        came in a hurry or got no answer, whether the page said that something failed, how far down
        the landing page was read, and which site the visit came from. A button is described by what
        kind of element it is and where on the page it sits, not by the words on it. A record also
        says which steps were taken: signing up, creating a playbook or a play, changing a diagram,
        a title, or a note, publishing, switching a link on, copying it, joining a playbook,
        exporting, printing, deleting the account, handing a play link on to X or LINE, and, behind
        a view link or a play link, what the link showed and which play in the order was opened. It
        says how many plays, never which. With a record go technical details such as the browser,
        the size of the screen, and the language. Google receives your IP address with it, as any
        site you connect to does, and says that Analytics uses the address to estimate a country and
        a city and does not store it.
      </p>
      <p>
        Left out are what you draw and write, the titles of your playbooks and plays, your name,
        your email address, and your user ID. A page's address is recorded as the kind of page it
        is, so the address of a view link, a play link, or an invite link is in no record, and
        neither is which playbook was open. Clicks on the field a play is drawn on are not recorded.
      </p>
      <p>
        While you are signed in, your records carry an internal identifier of your account, so that
        the operator can follow what happens between signing up and publishing. It is not your user
        ID, and it says who you are only to the operator. The records of someone who is not signed
        in are joined by a cookie alone.
      </p>
      <p>
        Google keeps the records for the operator: in Analytics for 14 months, and in a copy on
        BigQuery, a database of Google Cloud in Tokyo, for no longer than that. The operator reads
        them to decide what to fix. They are not used for advertising, and the parts of Analytics
        that serve advertising are switched off.
      </p>
      <p>
        Nothing is recorded while your browser sends the Global Privacy Control or the Do Not Track
        signal, both of which are settings of the browser, or while Google's{" "}
        <a href="https://tools.google.com/dlpage/gaoptout">opt-out add-on</a> is installed. Nothing
        is recorded either in a browser whose time zone is in the European Economic Area, the United
        Kingdom, or Switzerland.
      </p>

      <h2>Cookies</h2>
      <p>
        AirRaid sets two cookies of its own, both needed for it to work. The session cookie keeps
        you signed in after Google sends you back. The unlock cookie is set when you enter the
        password of a view link, applies to that link only, and lasts a year so the password is
        typed once per browser. Google Analytics sets two more, whose names start with "_ga", unless
        nothing is recorded for your browser. They hold a random number that tells one browser from
        another in the records above, apply to AirRaid alone, and last up to 14 months. There are no
        advertising cookies.
      </p>

      <h2>Who else handles the data</h2>
      <p>
        Cloudflare runs the application and stores the data; Google handles the sign-in and keeps
        the records of how AirRaid is used. Cloudflare keeps request logs (such as the IP address
        and the page requested) for a short time to run and protect the service, and the operator
        reads them only to find faults. Amazon Web Services relays the traffic between your browser
        and Cloudflare, and stores the daily backup of the database, encrypted, in its Tokyo region.
        Nobody but these three and Better Stack, described below, receives data, and it is never
        sold or used for advertising.
      </p>

      <h2>Error and performance reports</h2>
      <p>
        When something fails in AirRaid, and for a share of the requests, a report goes to Better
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
        after the first sign-in. What AirRaid stores about you (your name, email address, user ID,
        Google sign-in, and sessions) is deleted at once, and so are the playbooks you own, the ones
        you deleted in the last 30 days included, for the people you shared them with too. A
        playbook you made someone else the owner of before that stays. Plays you drew in other
        people's playbooks stay there, and so does the record of those playbooks; neither names you
        any longer. If you cannot sign in, or your account is suspended, write to the operator at
        the address below.
      </p>
      <p>
        The records of how AirRaid is used are not deleted with your account. The ones made while
        you were signed in then carry an identifier that belongs to no account, and they are gone
        when their 14 months are over. To have them removed sooner, write to the operator at the
        address below.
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
