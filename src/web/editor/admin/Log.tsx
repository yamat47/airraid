import { ActionHistory } from "./ActionHistory";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { getAdminActions } from "./api";
import { Pager, useSearch } from "./SearchList";

// Everything the operator did, the latest first. The pages of an account and of a playbook show
// the lines that are about them.
export function Log() {
  const [search, setSearch] = useSearch();
  const answer = useAdminAnswer(String(search.page), (signal) =>
    getAdminActions(search.page, signal),
  );

  return (
    <main className="page admin-page">
      <h1>Log</h1>
      <Answer answer={answer}>
        {({ actions, total }) => (
          <>
            <ActionHistory actions={actions} empty="The operator has changed nothing yet." />
            <Pager
              page={search.page}
              total={total}
              noun="lines"
              onPage={(page) => setSearch({ ...search, page })}
            />
          </>
        )}
      </Answer>
    </main>
  );
}
