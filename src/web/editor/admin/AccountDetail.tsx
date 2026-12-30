import { Link, useParams } from "react-router";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { getAdminAccount } from "./api";
import { formatCode, formatHandle, formatTime } from "./format";

const PROVIDER_NAMES: Readonly<Record<string, string>> = { google: "Google" };

export function AccountDetail() {
  const { id = "" } = useParams();
  const answer = useAdminAnswer(id, (signal) => getAdminAccount(id, signal));

  return (
    <main className="page admin-page">
      <Answer answer={answer} missing="There is no account with this id.">
        {({ account, providers, playbooks }) => (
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
          </>
        )}
      </Answer>
    </main>
  );
}
