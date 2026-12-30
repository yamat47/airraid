import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { AdminAccountResponse } from "../../../shared/admin";
import { ActionDialog } from "./ActionDialog";
import { ActionHistory } from "./ActionHistory";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { deleteAdminAccount, getAdminAccount, signOutAdminAccount } from "./api";
import { formatCode, formatHandle, formatTime } from "./format";

const PROVIDER_NAMES: Readonly<Record<string, string>> = { google: "Google" };

export function AccountDetail() {
  const { id = "" } = useParams();
  // Keyed, so that an open dialog and what was read belong to the account of the address.
  return <AccountPage key={id} id={id} />;
}

function AccountPage({ id }: { readonly id: string }) {
  const navigate = useNavigate();
  // Counts the changes made from this page: the account is read again after each.
  const [changes, setChanges] = useState(0);
  const [dialog, setDialog] = useState<"sign-out" | "delete" | null>(null);
  const answer = useAdminAnswer(`${id}:${changes}`, (signal) => getAdminAccount(id, signal));
  const close = () => setDialog(null);
  const readAgain = () => {
    setDialog(null);
    setChanges((count) => count + 1);
  };

  return (
    <main className="page admin-page">
      <Answer answer={answer} missing="There is no account with this id.">
        {({ account, providers, playbooks, actions }) => (
          <>
            <h1>{account.name}</h1>
            <dl className="admin-facts">
              <div>
                <dt>User ID</dt>
                <dd>{formatHandle(account.handle)}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{account.email}</dd>
              </div>
              <div>
                <dt>Signs in with</dt>
                <dd>
                  {providers.length === 0
                    ? "Nothing"
                    : providers.map((provider) => PROVIDER_NAMES[provider] ?? provider).join(", ")}
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatTime(account.createdAt)}</dd>
              </div>
              <div>
                <dt>Last seen</dt>
                <dd>{formatTime(account.lastSeenAt)}</dd>
              </div>
            </dl>
            <div className="admin-actions">
              <button
                type="button"
                className="button button-small"
                onClick={() => setDialog("sign-out")}
              >
                Sign out everywhere
              </button>
              <button
                type="button"
                className="button button-small button-danger"
                onClick={() => setDialog("delete")}
              >
                Delete account
              </button>
            </div>
            <section className="page-section">
              <h2>Playbooks</h2>
              {playbooks.length === 0 ? (
                <p className="muted">This account is in no playbook.</p>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Role</th>
                      <th scope="col">Since</th>
                    </tr>
                  </thead>
                  <tbody>
                    {playbooks.map((playbook) => (
                      <tr key={playbook.id}>
                        <th scope="row">
                          <Link to={`/admin/playbooks/${playbook.id}`}>
                            {formatCode(playbook.code)}
                          </Link>
                        </th>
                        <td>{playbook.role}</td>
                        <td>{formatTime(playbook.joinedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="page-section">
              <h2>History</h2>
              <ActionHistory
                actions={actions}
                empty="The operator has done nothing to this account."
              />
            </section>
            {dialog === "sign-out" && (
              <ActionDialog
                title="Sign out everywhere"
                act={(reason) => signOutAdminAccount(id, { reason })}
                onDone={readAgain}
                onClose={close}
              >
                <p>
                  Every session of {account.name} ends, on every device. They sign in again with
                  Google.
                </p>
              </ActionDialog>
            )}
            {dialog === "delete" && (
              <DeleteAccountDialog
                account={account}
                playbooks={playbooks}
                onDone={() => void navigate("/admin/accounts")}
                onClose={close}
              />
            )}
          </>
        )}
      </Answer>
    </main>
  );
}

type DeleteAccountDialogProps = Pick<AdminAccountResponse, "account" | "playbooks"> & {
  readonly onDone: () => void;
  readonly onClose: () => void;
};

// What a coach does on /profile/delete, for a coach who cannot sign in. The playbooks the account
// owns go with it, so they are named, and the request carries them: one the account came to own
// since is not deleted unseen.
function DeleteAccountDialog({ account, playbooks, onDone, onClose }: DeleteAccountDialogProps) {
  const owned = playbooks.filter(({ role }) => role === "owner");

  return (
    <ActionDialog
      title="Delete account"
      confirmation={
        account.handle === null
          ? { label: "Type the email address to confirm", word: account.email }
          : { label: "Type the user ID to confirm", word: account.handle }
      }
      act={(reason) =>
        deleteAdminAccount(account.id, { reason, playbookIds: owned.map(({ id }) => id) })
      }
      onDone={onDone}
      onClose={onClose}
    >
      <p>
        The account of {account.name} is deleted, with its sessions and its place in other coaches'
        playbooks. This cannot be taken back.
      </p>
      {owned.length > 0 && (
        <p>
          The playbooks it owns are deleted with it:{" "}
          {owned.map(({ code }) => formatCode(code)).join(", ")}. To keep one, make another coach
          its owner first.
        </p>
      )}
    </ActionDialog>
  );
}
