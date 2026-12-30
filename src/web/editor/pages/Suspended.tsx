import { useDocumentTitle } from "../../useDocumentTitle";
import { authClient } from "../auth-client";
import { CONTACT_EMAIL } from "../legal/operator";

// What a suspended account gets in place of every page behind the sign-in. The Worker answers
// its requests 403 `account_suspended`, so there is nothing else to show. The reason is not on
// the page: the terms give it on request, and the operator's record holds it.
export function Suspended() {
  useDocumentTitle("Account suspended");
  const signOut = () => {
    void authClient.signOut();
  };

  return (
    <main className="field-screen">
      <div>
        <h1>Account suspended</h1>
        <p role="status">
          The operator has suspended this account under the terms of use, so it cannot open or
          change anything. The playbooks you share stay available to their other coaches and
          players.
        </p>
        <p>
          To ask why, or to have the account deleted, write to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
        <button type="button" className="button button-primary" onClick={signOut}>
          Sign out
        </button>
      </div>
    </main>
  );
}
