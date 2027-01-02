import { LegalPage } from "../legal/LegalPage";
import { CONTACT_EMAIL, OPERATOR_NAME } from "../legal/operator";

// Describes what the application does today, nothing more. When the application starts storing or
// sharing something else, this page changes in the same pull request. It is written as a policy is
// (defined words, articles, "shall"), and says what is acquired, what for, who receives it, and how
// long it is kept, not how each screen works.
export function Privacy() {
  return (
    <LegalPage title="Privacy policy" updatedOn="2027-01-02">
      <p>
        This Privacy Policy (this "Policy") sets forth how {OPERATOR_NAME} (the "Operator") handles
        information relating to the persons who use AirRaid (the "Service"). This Policy applies to
        every person who accesses the Service (a "User"), whether by signing in, by accessing a view
        link or a play link, or otherwise.
      </p>

      <h2>Article 1 (Information Acquired)</h2>
      <p>The Operator acquires the following information in connection with the Service.</p>
      <ol>
        <li>
          <strong>Account information.</strong> A User signs in with a Google account. Upon sign-in
          the Operator receives from Google the User's name, email address, the address of the
          User's profile image, the identifier of the Google account, and the tokens issued by
          Google for the sign-in. The Operator does not receive the password of the Google account
          and does not access any other information held in it. The IP address and the browser
          information (user agent) from which a sign-in is made are recorded together with the
          session.
        </li>
        <li>
          <strong>Profile.</strong> The user ID that the User selects after the first sign-in, and
          the name that the User provides. The user ID cannot be changed thereafter. The date and
          time at which the User agreed to the Terms of Use and to this Policy, and the version so
          agreed to, are recorded.
        </li>
        <li>
          <strong>Content.</strong> The playbooks a User creates, the plays and templates in them
          (titles, notes, tags, and diagrams), the members of each playbook, and the images of
          published plays.
        </li>
        <li>
          <strong>Records of operations.</strong> The user who last saved a play, the time of that
          save, and the user who published a playbook are displayed to the members of the playbook.
          In addition, the Service records the operations performed on a playbook (including
          publication, changes to plays and templates, changes to members, and changes to links),
          together with the user who performed each operation and the time at which it was
          performed. These records are not displayed in the Service. The Operator may refer to them
          to the extent necessary to respond to inquiries from Users and to operate the Service.
          Each record is deleted one year after it is made.
        </li>
        <li>
          <strong>Usage information.</strong> Information on how the pages of the Service are used,
          acquired through Google Analytics as set forth in Article 5.
        </li>
        <li>
          <strong>Error and performance information.</strong> Information on errors and on the time
          taken to process requests, acquired as set forth in Article 6.
        </li>
      </ol>

      <h2>Article 2 (Purposes of Use)</h2>
      <p>The Operator uses the information acquired for the following purposes:</p>
      <ol>
        <li>
          to provide the Service, including authenticating Users and storing and displaying content;
        </li>
        <li>to respond to inquiries from Users;</li>
        <li>to take measures against acts that violate the Terms of Use;</li>
        <li>to detect and remedy faults in the Service; and</li>
        <li>to maintain and improve the Service.</li>
      </ol>
      <p>The Operator does not use the information for advertising and does not sell it.</p>

      <h2>Article 3 (Display to Other Persons)</h2>
      <ol>
        <li>
          The members of a playbook may view the whole of that playbook, including the names and
          user IDs of its other members. The email address of a User is not displayed to other
          Users.
        </li>
        <li>
          A view link is an unlisted address. Any person in possession of it may view the published
          version of the playbook without an account. The owner of the playbook may set a password
          on the link, disable it, or replace it at any time. The Service does not record which
          person accessed a view link. Failed attempts to enter a password are counted for each link
          for ten minutes in order to prevent unauthorized access, and the count does not identify
          any person.
        </li>
        <li>
          A play link is an unlisted address without a password, which the owner of a playbook may
          enable for one published play. Any person in possession of it may view that play (its
          diagram, title, tags, and notes) and no other part of the playbook. The page does not
          display the name of any User and requests search engines not to index it. The page ceases
          to be available when the link is disabled, when the playbook is published without that
          play, or when the playbook is deleted.
        </li>
        <li>
          Where a play link is posted to a third-party service, that service may acquire the page
          and its image in order to display a preview. The Operator is unable to delete information
          that a third-party service has so acquired.
        </li>
      </ol>

      <h2>Article 4 (Access by the Operator)</h2>
      <ol>
        <li>
          In order to respond to inquiries and to take measures under the Terms of Use, the Operator
          may view the following: in respect of an account, its name, user ID, email address, means
          of sign-in, dates of creation and last use, and the playbooks to which it belongs; and in
          respect of a playbook, its members, the dates on which it was created, changed, and
          published, and whether its links are enabled. The Operator's administration pages do not
          display the title of a playbook, the content of its plays, templates, or tags, or the
          address of any link.
        </li>
        <li>
          At the request of a User, or under the Terms of Use, the Operator may sign an account out,
          delete an account, transfer the ownership of a playbook, add or remove a member, disable a
          link, delete a playbook, and suspend an account or a playbook. The Operator records each
          such measure together with its date and the reason for it. That record identifies an
          account by an internal identifier and a playbook by its code, and is retained after the
          account or the playbook is deleted.
        </li>
      </ol>

      <h2>Article 5 (Usage Information)</h2>
      <ol>
        <li>
          For the purpose of improving the Service, the Operator acquires, through Google Analytics
          provided by Google, information on the pages viewed, the operations performed on them, the
          site from which a visit originated, and technical information such as the browser, the
          size of the screen, and the language. Google receives the IP address of the User in the
          course of the communication. According to Google, Google Analytics uses the IP address to
          estimate the country and city and does not store it. The manner in which Google handles
          information acquired from sites that use its services is set forth at{" "}
          <a href="https://policies.google.com/technologies/partner-sites">
            policies.google.com/technologies/partner-sites
          </a>
          .
        </li>
        <li>
          Usage information does not include diagrams, notes, the titles of playbooks or plays, the
          User's name, email address, or user ID, the address of any view link, play link, or invite
          link, or the identity of the playbook viewed.
        </li>
        <li>
          While a User is signed in, usage information is associated with an internal identifier of
          the account, which is distinct from the user ID and identifies the User only to the
          Operator. The usage information of a person who is not signed in is associated by means of
          a cookie only.
        </li>
        <li>
          Usage information is retained in Google Analytics for 14 months, and in BigQuery, a
          database of Google Cloud located in Tokyo, for no longer than that period. The functions
          of Google Analytics relating to advertising are disabled.
        </li>
        <li>
          Usage information is not acquired where the browser transmits the Global Privacy Control
          signal or the Do Not Track signal, where Google's{" "}
          <a href="https://tools.google.com/dlpage/gaoptout">opt-out add-on</a> is installed, or
          where the time zone of the browser is in the European Economic Area, the United Kingdom,
          or Switzerland.
        </li>
      </ol>

      <h2>Article 6 (Error and Performance Information)</h2>
      <p>
        For the purpose of detecting faults, information on errors, and on a portion of requests, is
        transmitted to Better Stack, a monitoring service. That information consists of the error,
        the page or request concerned, the time taken to process it, and technical information such
        as the language and time zone of the browser. It does not include the User's name or email
        address, cookies, passwords, the address of any view link or invite link, or the content of
        plays. Because the browser transmits this information directly, Better Stack receives the IP
        address of the User. Notices of errors are delivered to the Operator through Slack.
      </p>

      <h2>Article 7 (Cookies)</h2>
      <ol>
        <li>
          The Service sets the following cookies, which are necessary for its operation: a session
          cookie, which keeps a User signed in; a cookie that is set when a sign-in begins, is used
          to verify the response from Google, and is retained for five minutes; and an unlock
          cookie, which is set when the password of a view link is entered, applies to that link
          only, and is retained for one year.
        </li>
        <li>
          Unless usage information is not acquired pursuant to Article 5, Google Analytics sets
          cookies whose names begin with "_ga". They contain a random number that distinguishes one
          browser from another, apply to the Service only, and are retained for up to 14 months.
        </li>
        <li>The Service does not set cookies for advertising.</li>
      </ol>

      <h2>Article 8 (Service Providers)</h2>
      <ol>
        <li>
          The Operator uses the following service providers to the extent necessary to provide the
          Service:
          <ol>
            <li>
              Cloudflare, which runs the Service and stores its data in the Asia-Pacific region, and
              which retains request logs (including the IP address and the page requested) for a
              short period in order to operate and protect the Service, to which the Operator refers
              only for the purpose of detecting faults;
            </li>
            <li>Google, which performs the sign-in and retains usage information;</li>
            <li>
              Amazon Web Services, which relays communications between the browser and Cloudflare
              and stores an encrypted daily backup of the database in its Tokyo region; and
            </li>
            <li>Better Stack and Slack, as set forth in Article 6.</li>
          </ol>
        </li>
        <li>
          The service providers set forth in the preceding paragraph may handle information on
          servers located outside Japan, including in the United States of America and in the member
          states of the European Union.
        </li>
        <li>
          The Operator does not provide information to any other third party, except where required
          by law.
        </li>
      </ol>

      <h2>Article 9 (Retention and Deletion)</h2>
      <ol>
        <li>
          The owner of a playbook may delete it. A deleted playbook is retained for 30 days, during
          which it is available only to its owner for restoration, and is thereafter erased together
          with its plays, members, links, and the images of its published plays. The owner may also
          erase it immediately. A deleted play is likewise retained for 30 days, during which it may
          be restored, and is thereafter erased, and it may also be erased immediately. Where a
          playbook is published again, the images of the plays so replaced are erased.
        </li>
        <li>
          A member of a playbook may make a copy of it. Such a copy belongs to the member who made
          it and is not affected by the deletion of the original playbook, by the removal of that
          member, or by the deletion of the account of the original owner.
        </li>
        <li>
          A User may delete the User's account from within the Service. Upon deletion, the account
          information, the profile, and the sessions of the User are erased immediately, as are the
          playbooks the User owns (including those deleted within the preceding 30 days), which
          thereby cease to be available to the Users with whom they were shared. Playbooks whose
          ownership the User transferred beforehand are not erased. The plays the User created in
          the playbooks of other Users, and the records of operations of those playbooks, are not
          erased but cease to be associated with the User. A User who is unable to sign in, or whose
          account is suspended, may request deletion by contacting the Operator.
        </li>
        <li>
          Usage information is not erased upon the deletion of an account. It ceases to be
          associated with any account and is erased upon the expiry of the period set forth in
          Article 5. A User may request earlier erasure by contacting the Operator.
        </li>
        <li>
          For the purpose of recovery from faults, Cloudflare retains a history of the database and
          a backup is stored daily as set forth in Article 8. Erased information remains in that
          history and in those backups for up to 30 days.
        </li>
      </ol>

      <h2>Article 10 (Security Control Measures)</h2>
      <p>
        The Operator takes necessary and appropriate measures for the security control of the
        information, including limiting the persons who handle it to the Operator, restricting
        access to the systems in which it is stored, encrypting communications and backups, and
        ascertaining the systems for the protection of personal information of the countries in
        which it is handled. Further particulars are provided upon request.
      </p>

      <h2>Article 11 (Requests for Disclosure and the Like)</h2>
      <ol>
        <li>
          A User may request, pursuant to the Act on the Protection of Personal Information of
          Japan, notification of the purposes of use, disclosure, correction, addition, or deletion,
          suspension of use or erasure, and suspension of provision to third parties, in respect of
          the retained personal data relating to the User, as well as disclosure of the records of
          its provision to third parties, by contacting the Operator at the address set forth in
          Article 14.
        </li>
        <li>
          The Operator shall respond to such a request without delay after verifying that it is made
          by the User concerned, by means of the email address of the User's account or by other
          appropriate means. No fee is charged for a request.
        </li>
      </ol>

      <h2>Article 12 (Minors)</h2>
      <p>
        A person under the age of 13 may not create an account. Where the Operator becomes aware
        that an account belongs to such a person, the Operator deletes the account and the
        information relating to it.
      </p>

      <h2>Article 13 (Amendment)</h2>
      <p>
        The Operator may amend this Policy. The date of the latest amendment is indicated at the top
        of this page. Where an amendment materially changes the handling of information, the
        Operator gives notice of it on the Service in advance.
      </p>

      <h2>Article 14 (Contact)</h2>
      <p>
        Inquiries and requests concerning the handling of information shall be addressed to{" "}
        {OPERATOR_NAME} at {CONTACT_EMAIL}. Where an inquiry concerns a playbook, the User is
        requested to identify it by the code shown in the list of playbooks. The address of the
        Operator is provided without delay upon request.
      </p>
    </LegalPage>
  );
}
