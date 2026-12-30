import { Link, useParams } from "react-router";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import { getAdminPlaybook } from "./api";
import { formatCode, formatHandle, formatTime, VIEW_LINK_LABELS } from "./format";

export function PlaybookDetail() {
  const { id = "" } = useParams();
  const answer = useAdminAnswer(id, (signal) => getAdminPlaybook(id, signal));

  return (
    <main className="page admin-page">
      <Answer answer={answer} missing="There is no playbook with this id.">
        {({ playbook, members }) => (
          <>
            <h1>Playbook {formatCode(playbook.code)}</h1>
            <dl className="admin-facts">
              <div>
                <dt>Created</dt>
                <dd>{formatTime(playbook.createdAt)}</dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{formatTime(playbook.updatedAt)}</dd>
              </div>
              <div>
                <dt>Published</dt>
                <dd>{formatTime(playbook.publishedAt)}</dd>
              </div>
              <div>
                <dt>Players' link</dt>
                <dd>{VIEW_LINK_LABELS[playbook.viewLink]}</dd>
              </div>
              <div>
                <dt>Invite link</dt>
                <dd>{playbook.hasInviteLink ? "On" : "Off"}</dd>
              </div>
            </dl>
            <section className="page-section">
              <h2>Coaches</h2>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">User ID</th>
                    <th scope="col">Role</th>
                    <th scope="col">Since</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.userId}>
                      <th scope="row">
                        <Link to={`/admin/accounts/${member.userId}`}>{member.name}</Link>
                      </th>
                      <td>{formatHandle(member.handle)}</td>
                      <td>{member.role}</td>
                      <td>{formatTime(member.joinedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </Answer>
    </main>
  );
}
