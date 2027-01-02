import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, COURT_OF_VENUE, GOVERNING_LAW, OPERATOR_NAME } from "../legal/operator";

// Written as terms are: defined words, articles, and "shall". The screens talk to a user as one
// person would ("The words" in docs/design.md); this page is read for what it binds them to.
export function Terms() {
  return (
    <LegalPage title="Terms of use" updatedOn="2027-01-02">
      <p>
        These Terms of Use (these "Terms") set forth the conditions for the use of AirRaid (the
        "Service"), a service operated by {OPERATOR_NAME} (the "Operator") for creating diagrams of
        American football plays, compiling them into playbooks, and sharing them.
      </p>

      <h2>Article 1 (Acceptance)</h2>
      <p>
        Any person who signs in to the Service or accesses a view link or a play link (a "User")
        shall be deemed to have agreed to these Terms.
      </p>

      <h2>Article 2 (Account)</h2>
      <ol>
        <li>
          A User shall sign in to the Service with a Google account held by that User, and shall be
          responsible for all acts performed under that account.
        </li>
        <li>
          A User shall not permit any third party to use the User's account. A playbook shall be
          shared by inviting other Users to it, and not by sharing the means of signing in.
        </li>
      </ol>

      <h2>Article 3 (Purpose of Use and Prohibited Acts)</h2>
      <ol>
        <li>
          The Service is provided for personal use and for the activities of a team, in respect of
          the playbooks a User creates, the playbooks to which the User is invited, and the persons
          with whom the User shares them.
        </li>
        <li>
          A User shall not engage in any of the following acts:
          <ol>
            <li>storing on the Service any material that the User has no right to use;</li>
            <li>
              accessing, or attempting to access, a playbook to which the User has not been invited;
              or
            </li>
            <li>intentionally placing an excessive load on the Service.</li>
          </ol>
        </li>
      </ol>

      <h2>Article 4 (Playbooks and Links)</h2>
      <ol>
        <li>
          The rights in a playbook shall remain with the User who holds them. The User grants the
          Operator permission to use the playbook solely to the extent necessary to provide the
          Service, namely to store it, to display it to the Users invited to it, and to display its
          published version to any person who accesses its view link.
        </li>
        <li>
          The User shall determine, on the User's own responsibility, to whom a link is given. A
          view link is unlisted but is not private, and any person in possession of it may view the
          published version of the playbook. The User may set a password on a view link.
        </li>
        <li>
          A play link gives access to one published play. Where the owner of a playbook enables a
          play link, any person in possession of it may view that play, and no other part of the
          playbook, for as long as the link remains enabled. A play link is unlisted and cannot be
          protected by a password.
        </li>
      </ol>

      <h2>Article 5 (Disclaimer and Limitation of Liability)</h2>
      <ol>
        <li>
          The Service is provided free of charge and on an "as is" basis. The Operator does not
          warrant that the Service will be available at all times, will be free from defects, or
          will continue to be provided in its present form, and may change or discontinue the
          Service.
        </li>
        <li>
          To the extent permitted by applicable law, the Operator shall not be liable for any damage
          arising from the use of the Service, including the loss of data. The User shall keep, on
          the User's own responsibility, copies of any data the User needs, such as the PDF of a
          playbook.
        </li>
      </ol>

      <h2>Article 6 (Suspension)</h2>
      <ol>
        <li>
          The Operator may suspend or delete an account or a playbook that violates these Terms or
          causes harm to the Service or to other Users, and shall state the reason upon request.
        </li>
        <li>
          A suspended account may sign in, whereupon the User is notified of the suspension, but may
          not view or change any content and may not delete itself. A User who wishes a suspended
          account to be deleted shall contact the Operator. The playbooks owned by a suspended
          account shall remain available to the Users with whom they are shared.
        </li>
        <li>
          A suspended playbook may be viewed by its members but may not be changed, published,
          shared, transferred, or duplicated, and its view link, play links, and invite link shall
          cease to function. Its owner may delete it, and its other members may leave it. A
          suspension shall remain in effect until the Operator lifts it.
        </li>
      </ol>

      <h2>Article 7 (Amendment)</h2>
      <p>
        The Operator may amend these Terms. The date of the latest amendment is indicated at the top
        of this page. A User who uses the Service after an amendment shall be deemed to have agreed
        to these Terms as amended.
      </p>

      <h2>Article 8 (Governing Law and Jurisdiction)</h2>
      <p>
        These Terms shall be governed by {GOVERNING_LAW}. Any dispute arising out of or in
        connection with these Terms or the Service that is not resolved through consultation shall
        be subject to the exclusive jurisdiction of {COURT_OF_VENUE} as the court of first instance.
      </p>

      <h2>Article 9 (Contact)</h2>
      <p>
        Inquiries concerning these Terms shall be addressed to {OPERATOR_NAME} at {CONTACT_EMAIL}.
      </p>
    </LegalPage>
  );
}
