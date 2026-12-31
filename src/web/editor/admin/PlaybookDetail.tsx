import { useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { AdminPlaybookMember } from "../../../shared/admin";
import { ROLE_NAMES } from "../playbook/roleNames";
import { ActionDialog } from "./ActionDialog";
import { ActionHistory } from "./ActionHistory";
import { useAdminAnswer } from "./AdminLock";
import { Answer } from "./Answer";
import {
  addAdminMember,
  deleteAdminPlaybook,
  getAdminPlaybook,
  removeAdminMember,
  revokeAdminInviteLink,
  revokeAdminViewLink,
  suspendAdminPlaybook,
  transferAdminPlaybook,
  unsuspendAdminPlaybook,
} from "./api";
import { formatCode, formatHandle, formatTime } from "./format";
import { InviteLinkMark, PublishedMark, StandingMark, ViewLinkMark } from "./StateMark";

type Dialog =
  | {
      readonly kind:
        | "revoke-view-link"
        | "revoke-invite-link"
        | "add-member"
        | "suspend"
        | "unsuspend"
        | "delete";
    }
  | { readonly kind: "transfer" | "remove"; readonly member: AdminPlaybookMember };

export function PlaybookDetail() {
  const { id = "" } = useParams();
  // Keyed, so that an open dialog and what was read belong to the playbook of the address.
  return <PlaybookPage key={id} id={id} />;
}

function PlaybookPage({ id }: { readonly id: string }) {
  const navigate = useNavigate();
  // Counts the changes made from this page: the playbook is read again after each.
  const [changes, setChanges] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const answer = useAdminAnswer(`${id}:${changes}`, (signal) => getAdminPlaybook(id, signal));
  const close = () => setDialog(null);
  const readAgain = () => {
    setDialog(null);
    setChanges((count) => count + 1);
  };

  return (
    <main className="page admin-page">
      <Answer answer={answer} missing="There's no playbook with this ID.">
        {({ playbook, members, actions }) => (
          <>
            <h1>Playbook {formatCode(playbook.code)}</h1>
            <dl className="admin-facts">
              {playbook.suspendedAt !== null && (
                <div>
                  <dt>Suspended</dt>
                  <dd className="admin-state-with-time">
                    <StandingMark suspendedAt={playbook.suspendedAt} />
                    <span className="muted">{formatTime(playbook.suspendedAt)}</span>
                  </dd>
                </div>
              )}
              {playbook.deletedAt !== null && (
                <div>
                  <dt>Deleted</dt>
                  <dd className="admin-state-with-time">
                    <StandingMark suspendedAt={null} deletedAt={playbook.deletedAt} />
                    <span className="muted">{formatTime(playbook.deletedAt)}</span>
                  </dd>
                </div>
              )}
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
                <dd>
                  <PublishedMark at={playbook.publishedAt} format={formatTime} />
                </dd>
              </div>
              <div>
                <dt>View link</dt>
                <dd className="admin-state-with-action">
                  <ViewLinkMark viewLink={playbook.viewLink} />
                  {playbook.viewLink !== "off" && (
                    <button
                      type="button"
                      className="link-button"
                      aria-label="Turn off the view link"
                      onClick={() => setDialog({ kind: "revoke-view-link" })}
                    >
                      Turn off
                    </button>
                  )}
                </dd>
              </div>
              <div>
                <dt>Invite link</dt>
                <dd className="admin-state-with-action">
                  <InviteLinkMark isOn={playbook.hasInviteLink} />
                  {playbook.hasInviteLink && (
                    <button
                      type="button"
                      className="link-button"
                      aria-label="Turn off the invite link"
                      onClick={() => setDialog({ kind: "revoke-invite-link" })}
                    >
                      Turn off
                    </button>
                  )}
                </dd>
              </div>
            </dl>
            <div className="admin-actions">
              <button
                type="button"
                className="button button-small"
                onClick={() => setDialog({ kind: "add-member" })}
              >
                Add an editor
              </button>
              <button
                type="button"
                className="button button-small"
                onClick={() =>
                  setDialog({ kind: playbook.suspendedAt === null ? "suspend" : "unsuspend" })
                }
              >
                {playbook.suspendedAt === null ? "Suspend playbook" : "Lift suspension"}
              </button>
              <button
                type="button"
                className="button button-small button-danger"
                onClick={() => setDialog({ kind: "delete" })}
              >
                Delete playbook
              </button>
            </div>
            <section className="page-section">
              <h2>People with access</h2>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">User ID</th>
                    <th scope="col">Role</th>
                    <th scope="col">Since</th>
                    <th scope="col">
                      <span className="visually-hidden">Change</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.userId}>
                      <th scope="row">
                        <Link to={`/admin/accounts/${member.userId}`}>{member.name}</Link>
                      </th>
                      <td>{formatHandle(member.handle)}</td>
                      <td>{ROLE_NAMES[member.role]}</td>
                      <td>{formatTime(member.joinedAt)}</td>
                      <td className="admin-row-actions">
                        {member.role !== "owner" && (
                          <>
                            <button
                              type="button"
                              className="button button-small"
                              onClick={() => setDialog({ kind: "transfer", member })}
                            >
                              Make owner
                            </button>
                            <button
                              type="button"
                              className="button button-small"
                              onClick={() => setDialog({ kind: "remove", member })}
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="page-section">
              <h2>Log</h2>
              <ActionHistory actions={actions} empty="No operator actions on this playbook yet." />
            </section>
            {dialog !== null && (
              <PlaybookDialog
                dialog={dialog}
                playbookId={id}
                code={formatCode(playbook.code)}
                ownerName={playbook.owner.name}
                onDone={
                  dialog.kind === "delete" ? () => void navigate("/admin/playbooks") : readAgain
                }
                onClose={close}
              />
            )}
          </>
        )}
      </Answer>
    </main>
  );
}

type PlaybookDialogProps = {
  readonly dialog: Dialog;
  readonly playbookId: string;
  readonly code: string;
  readonly ownerName: string;
  readonly onDone: () => void;
  readonly onClose: () => void;
};

function PlaybookDialog({
  dialog,
  playbookId,
  code,
  ownerName,
  onDone,
  onClose,
}: PlaybookDialogProps) {
  const handleId = useId();
  const callbacks = { onDone, onClose };

  switch (dialog.kind) {
    case "revoke-view-link":
      return (
        <ActionDialog
          title="Turn off the view link"
          act={(reason) => revokeAdminViewLink(playbookId, { reason })}
          {...callbacks}
        >
          <p>
            The link that was sent out will stop opening playbook {code}. Its owner can turn the
            link back on, but it gets a new address.
          </p>
        </ActionDialog>
      );
    case "revoke-invite-link":
      return (
        <ActionDialog
          title="Turn off the invite link"
          act={(reason) => revokeAdminInviteLink(playbookId, { reason })}
          {...callbacks}
        >
          <p>
            Nobody will be able to join playbook {code} with the link that was sent out. The people
            in it stay, and its owner can turn the link back on, but it gets a new address.
          </p>
        </ActionDialog>
      );
    case "add-member":
      return (
        <ActionDialog
          title="Add an editor"
          act={(reason, form) =>
            addAdminMember(playbookId, { reason, handle: String(form.get("handle") ?? "") })
          }
          {...callbacks}
        >
          <p>
            The account will become an editor of playbook {code}, without using the invite link.
          </p>
          <div className="field">
            <label htmlFor={handleId}>User ID of the account</label>
            <input id={handleId} name="handle" autoComplete="off" required />
          </div>
        </ActionDialog>
      );
    case "transfer":
      return (
        <ActionDialog
          title="Make owner"
          act={(reason) =>
            transferAdminPlaybook(playbookId, { reason, userId: dialog.member.userId })
          }
          {...callbacks}
        >
          <p>
            {dialog.member.name} will become the owner of playbook {code}, and {ownerName} will
            become an editor.
          </p>
        </ActionDialog>
      );
    case "remove":
      return (
        <ActionDialog
          title="Remove"
          act={(reason) => removeAdminMember(playbookId, dialog.member.userId, { reason })}
          {...callbacks}
        >
          <p>
            {dialog.member.name} will be removed from playbook {code}. The invite link will be
            turned off too, as when the owner removes someone.
          </p>
        </ActionDialog>
      );
    case "suspend":
      return (
        <ActionDialog
          title="Suspend playbook"
          act={(reason) => suspendAdminPlaybook(playbookId, { reason })}
          {...callbacks}
        >
          <p>
            The view link and the invite link of playbook {code} will stop working. The people in it
            will still be able to read it, but not to change, publish, share, or copy it, and its
            pages will tell them it's suspended. Its owner can still delete it, and the others can
            leave it.
          </p>
        </ActionDialog>
      );
    case "unsuspend":
      return (
        <ActionDialog
          title="Lift suspension"
          act={(reason) => unsuspendAdminPlaybook(playbookId, { reason })}
          {...callbacks}
        >
          <p>
            Playbook {code} can be used again, as before. The links that were on will work again at
            the same addresses.
          </p>
        </ActionDialog>
      );
    case "delete":
      return (
        <ActionDialog
          title="Delete playbook"
          confirmation={{ label: "Type the code to confirm", word: code }}
          act={(reason) => deleteAdminPlaybook(playbookId, { reason })}
          {...callbacks}
        >
          <p>
            Playbook {code} will be deleted for everyone in it, along with its plays, its links, and
            its published version. It won't be kept for 30 days, as it is when its owner deletes it.
            This can't be undone.
          </p>
        </ActionDialog>
      );
    default:
      return dialog satisfies never;
  }
}
