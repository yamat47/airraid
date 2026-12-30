import { Link } from "react-router";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { searchAdminPlaybooks } from "./api";
import { formatCode, formatDay } from "./format";
import { Pager, SearchForm, useSearch } from "./SearchList";
import { InviteLinkMark, PublishedMark, StandingMark, ViewLinkMark } from "./StateMark";

// The playbooks by their codes. A title is what a coach wrote, and the operator is not shown it.
export function Playbooks() {
  const [search, setSearch] = useSearch();
  const answer = useAdminAnswer(JSON.stringify(search), (signal) =>
    searchAdminPlaybooks(search, signal),
  );

  return (
    <main className="page admin-page">
      <h1>Playbooks</h1>
      <SearchForm
        label="Code, or the address of the playbook or of one of its links"
        query={search.query}
        onSearch={(query) => setSearch({ query, page: 1 })}
      />
      <Answer answer={answer}>
        {({ playbooks, total }) => (
          <>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Owner</th>
                  <th scope="col" className="admin-number">
                    Coaches
                  </th>
                  <th scope="col">Updated</th>
                  <th scope="col">Published</th>
                  <th scope="col">Players' link</th>
                  <th scope="col">Invite link</th>
                </tr>
              </thead>
              <tbody>
                {playbooks.map((playbook) => (
                  <tr key={playbook.id}>
                    <th scope="row">
                      <Link to={`/admin/playbooks/${playbook.id}`}>
                        {formatCode(playbook.code)}
                      </Link>{" "}
                      <StandingMark
                        suspendedAt={playbook.suspendedAt}
                        deletedAt={playbook.deletedAt}
                      />
                    </th>
                    <td>
                      <Link to={`/admin/accounts/${playbook.owner.id}`}>{playbook.owner.name}</Link>
                    </td>
                    <td className="admin-number">{playbook.members}</td>
                    <td>{formatDay(playbook.updatedAt)}</td>
                    <td>
                      <PublishedMark at={playbook.publishedAt} format={formatDay} />
                    </td>
                    <td>
                      <ViewLinkMark viewLink={playbook.viewLink} />
                    </td>
                    <td>
                      <InviteLinkMark isOn={playbook.hasInviteLink} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager
              page={search.page}
              total={total}
              noun="playbooks"
              onPage={(page) => setSearch({ ...search, page })}
            />
          </>
        )}
      </Answer>
    </main>
  );
}
