import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { getAdminOverview } from "./api";

export function Overview() {
  const answer = useAdminAnswer("overview", getAdminOverview);

  return (
    <main className="page admin-page">
      <h1>Overview</h1>
      <Answer answer={answer}>
        {(overview) => (
          <dl className="admin-facts">
            <div>
              <dt>Accounts</dt>
              <dd>{overview.accounts}</dd>
            </div>
            <div>
              <dt>New in the last 30 days</dt>
              <dd>{overview.accountsLast30Days}</dd>
            </div>
            <div>
              <dt>Suspended accounts</dt>
              <dd>{overview.suspendedAccounts}</dd>
            </div>
            <div>
              <dt>Playbooks</dt>
              <dd>{overview.playbooks}</dd>
            </div>
            <div>
              <dt>Published</dt>
              <dd>{overview.publishedPlaybooks}</dd>
            </div>
            <div>
              <dt>Suspended playbooks</dt>
              <dd>{overview.suspendedPlaybooks}</dd>
            </div>
          </dl>
        )}
      </Answer>
    </main>
  );
}
