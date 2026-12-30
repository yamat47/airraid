import { Link } from "react-router";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { searchAdminAccounts } from "./api";
import { formatDay, formatHandle } from "./format";
import { Pager, SearchForm, useSearch } from "./SearchList";
import { StandingMark } from "./StateMark";

export function Accounts() {
  const [search, setSearch] = useSearch();
  const answer = useAdminAnswer(JSON.stringify(search), (signal) =>
    searchAdminAccounts(search, signal),
  );

  return (
    <main className="page admin-page">
      <h1>Accounts</h1>
      <SearchForm
        label="Email address, user ID, or name"
        query={search.query}
        onSearch={(query) => setSearch({ query, page: 1 })}
      />
      <Answer answer={answer}>
        {({ accounts, total }) => (
          <>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">User ID</th>
                  <th scope="col">Email</th>
                  <th scope="col">Created</th>
                  <th scope="col">Last seen</th>
                  <th scope="col" className="admin-number">
                    Owns
                  </th>
                  <th scope="col" className="admin-number">
                    Edits
                  </th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <th scope="row">
                      <Link to={`/admin/accounts/${account.id}`}>{account.name}</Link>{" "}
                      <StandingMark suspendedAt={account.suspendedAt} />
                    </th>
                    <td>{formatHandle(account.handle)}</td>
                    <td>{account.email}</td>
                    <td>{formatDay(account.createdAt)}</td>
                    <td>{formatDay(account.lastSeenAt)}</td>
                    <td className="admin-number">{account.ownedPlaybooks}</td>
                    <td className="admin-number">{account.joinedPlaybooks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager
              page={search.page}
              total={total}
              noun="accounts"
              onPage={(page) => setSearch({ ...search, page })}
            />
          </>
        )}
      </Answer>
    </main>
  );
}
