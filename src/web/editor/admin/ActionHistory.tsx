import type { ReactNode } from "react";
import { Link } from "react-router";
import type { AdminAction } from "../../../shared/admin";
import { formatCode, formatTime } from "./format";

// The record of what the operator did: one line per change, with its reason. An account that is
// gone has no name left, and a playbook that is gone is named by the code the line kept.

function accountOf({ account }: AdminAction): ReactNode {
  if (account === null) return "an account";
  if (account.name === null) return "an account that is gone";
  return <Link to={`/admin/accounts/${account.id}`}>{account.name}</Link>;
}

function playbookOf({ action, playbook }: AdminAction): ReactNode {
  if (playbook === null) return "a playbook";
  const name = `playbook ${formatCode(playbook.code)}`;
  // The page of a deleted playbook is gone with it.
  if (action === "delete-playbook") return name;
  return <Link to={`/admin/playbooks/${playbook.id}`}>{name}</Link>;
}

function describe(line: AdminAction): ReactNode {
  const account = accountOf(line);
  const playbook = playbookOf(line);
  switch (line.action) {
    case "sign-out-account":
      return <>Signed {account} out everywhere</>;
    case "delete-account":
      return <>Deleted the account of {account}</>;
    case "transfer-playbook":
      return (
        <>
          Made {account} the owner of {playbook}
        </>
      );
    case "add-member":
      return (
        <>
          Added {account} to {playbook}
        </>
      );
    case "remove-member":
      return (
        <>
          Removed {account} from {playbook}
        </>
      );
    case "revoke-invite-link":
      return <>Switched the invite link of {playbook} off</>;
    case "revoke-view-link":
      return <>Switched the players' link of {playbook} off</>;
    case "delete-playbook":
      return (
        <>
          Deleted {playbook}, owned by {account}
        </>
      );
    case "suspend-account":
      return <>Suspended the account of {account}</>;
    case "lift-account-suspension":
      return <>Lifted the suspension of the account of {account}</>;
    case "suspend-playbook":
      return (
        <>
          Suspended {playbook}, owned by {account}
        </>
      );
    case "lift-playbook-suspension":
      return (
        <>
          Lifted the suspension of {playbook}, owned by {account}
        </>
      );
    default:
      return line.action satisfies never;
  }
}

type ActionHistoryProps = {
  readonly actions: readonly AdminAction[];
  /** What stands in the table's place when nothing was done. */
  readonly empty: string;
};

export function ActionHistory({ actions, empty }: ActionHistoryProps) {
  if (actions.length === 0) return <p className="muted">{empty}</p>;

  return (
    <table className="admin-table">
      <thead>
        <tr>
          <th scope="col">When</th>
          <th scope="col">What</th>
          <th scope="col">Reason</th>
          <th scope="col">By</th>
        </tr>
      </thead>
      <tbody>
        {actions.map((line) => (
          <tr key={line.id}>
            <td className="admin-nowrap">{formatTime(line.at)}</td>
            <td>{describe(line)}</td>
            <td className="admin-reason">{line.reason}</td>
            <td>{line.operator.name ?? "An operator who is gone"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
