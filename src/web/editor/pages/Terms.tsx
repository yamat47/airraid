import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, COURT_OF_VENUE, GOVERNING_LAW, OPERATOR_NAME } from "../legal/operator";

export function Terms() {
  return (
    <LegalPage title="Terms of use" updatedOn="2026-12-30">
      <p>
        Airraid is a service run by {OPERATOR_NAME} (the operator) for American football coaches to
        draw plays, keep them in playbooks, and share them with their teams. By signing in or
        opening a view link you accept these terms.
      </p>

      <h2>Your account</h2>
      <p>
        You sign in with your own Google account, and what is done under it is yours. Keep the
        account to yourself; a playbook is shared by inviting the other coaches, not by sharing a
        sign-in.
      </p>

      <h2>What Airraid is for</h2>
      <p>
        Airraid is for personal use and for the work of a team: your own playbooks, the playbooks of
        the staff you coach with, and the players you hand them to. Do not use it to store material
        you have no right to, to reach playbooks you were not invited to, or to put a deliberate
        load on the service.
      </p>

      <h2>Your playbooks</h2>
      <p>
        Your playbooks remain yours. You give the operator only what is needed to run the service:
        storing them, showing them to the coaches you invite, and showing the published version to
        whoever opens the view link. You decide who gets a link; a link is unlisted, not private,
        and a password is there for playbooks that need more.
      </p>

      <h2>No warranty</h2>
      <p>
        Airraid is provided as it is and free of charge. The operator does not promise that it is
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
        playbooks it owns stay available to their other coaches and to the players.
      </p>
      <p>
        A suspended playbook can be read by its coaches and not changed, published, shared, handed
        over, or copied, and its players' link and invite link stop opening. A coach can leave it
        and its owner can delete it. A suspension lasts until the operator lifts it.
      </p>

      <h2>Changes</h2>
      <p>
        These terms may change; the date at the top says when they last did. Using Airraid after a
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
