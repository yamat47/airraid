import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, COURT_OF_VENUE, GOVERNING_LAW, OPERATOR_NAME } from "../legal/operator";

export function Terms() {
  return (
    <LegalPage title="Terms of use" updatedOn="2027-01-01">
      <p>
        AirRaid is a service run by {OPERATOR_NAME} (the operator) for drawing American football
        plays, keeping them in playbooks, and sharing them with a team. By signing in or opening a
        view link or a play link you accept these terms.
      </p>

      <h2>Your account</h2>
      <p>
        You sign in with your own Google account, and what is done under it is yours. Keep the
        account to yourself; a playbook is shared by inviting other people into it, not by sharing a
        sign-in.
      </p>

      <h2>What AirRaid is for</h2>
      <p>
        AirRaid is for personal use and for the work of a team: your own playbooks, the playbooks
        you are invited to, and the people you share them with. Do not use it to store material you
        have no right to, to reach playbooks you were not invited to, or to put a deliberate load on
        the service.
      </p>

      <h2>Your playbooks</h2>
      <p>
        Your playbooks remain yours. You give the operator only what is needed to run the service:
        storing them, showing them to the people you invite, and showing the published version to
        whoever opens the view link. You decide who gets a link; a link is unlisted, not private,
        and a password is there for playbooks that need more.
      </p>
      <p>
        A play link is a link to one play. The owner of a playbook turns it on to show one published
        play to the people the link is given to, for example in a post or a chat. It is unlisted
        like a view link and has no password: anyone who has the address sees that play and nothing
        else of the playbook, for as long as the link is on.
      </p>

      <h2>No warranty</h2>
      <p>
        AirRaid is provided as it is and free of charge. The operator does not promise that it is
        always available, free of faults, or kept in its current form, and may change or close it.
        To the extent the law allows, the operator is not liable for loss that follows from using
        it, including lost data. Keep your own copy of what matters, for example the PDF of a
        playbook.
      </p>

      <h2>Suspension</h2>
      <p>
        The operator may suspend or delete an account or a playbook that breaks these terms or harms
        the service or the people who use it, and says why when asked.
      </p>
      <p>
        A suspended account can still sign in, and then reads that it is suspended. It cannot open
        or change anything and cannot delete itself; to have it deleted, write to the operator. The
        playbooks it owns stay available to the people they are shared with.
      </p>
      <p>
        A suspended playbook can be read by the people in it and not changed, published, shared,
        handed over, or copied, and its view link, its play links, and its invite link stop opening.
        Its owner can delete it, and the others can leave it. A suspension lasts until the operator
        lifts it.
      </p>

      <h2>Changes</h2>
      <p>
        These terms may change; the date at the top says when they last did. Using AirRaid after a
        change means you accept the new terms.
      </p>

      <h2>Law and venue</h2>
      <p>
        These terms are governed by {GOVERNING_LAW}. A dispute that cannot be settled by talking is
        brought before {COURT_OF_VENUE}, which has exclusive jurisdiction as the court of first
        instance.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms go to {OPERATOR_NAME} at {CONTACT_EMAIL}.
      </p>
    </LegalPage>
  );
}
