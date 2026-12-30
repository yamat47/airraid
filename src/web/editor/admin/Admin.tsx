import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, Route, Routes } from "react-router";
import { ApiError } from "../api";
import { NotFound } from "../pages/NotFound";
import { AccountDetail } from "./AccountDetail";
import { Accounts } from "./Accounts";
import { AdminLockContext } from "./AdminLock";
import "./admin.css";
import { useDocumentTitle } from "../../useDocumentTitle";
import { getAdminSession } from "./api";
import { Log } from "./Log";
import { Overview } from "./Overview";
import { PassphraseForm } from "./PassphraseForm";
import { PlaybookDetail } from "./PlaybookDetail";
import { Playbooks } from "./Playbooks";

type GateState = "checking" | "missing" | "locked" | "error" | "open";

// /admin: the operator's pages ("The operator's pages" in docs/design.md). The Worker answers 404
// to everyone who is not an operator, signed in or not, and the page is then the one any unknown
// address gets. An operator types the passphrase first, and again when its hour is over.
export function Admin() {
  const [state, setState] = useState<GateState>("checking");

  useEffect(() => {
    const controller = new AbortController();
    getAdminSession(controller.signal)
      .then(() => setState("open"))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const status = error instanceof ApiError ? error.status : 0;
        setState(status === 404 ? "missing" : status === 401 ? "locked" : "error");
      });
    return () => controller.abort();
  }, []);

  if (state === "checking") return null;
  if (state === "missing") return <NotFound />;
  if (state === "error") {
    return (
      <main className="page">
        <p className="notice notice-error">This could not be loaded. Reload the page.</p>
      </main>
    );
  }
  if (state === "locked") return <PassphraseForm onUnlocked={() => setState("open")} />;

  return (
    <AdminLockContext value={() => setState("locked")}>
      <header className="app-header">
        <nav className="app-header-path" aria-label="Breadcrumb">
          <Link to="/playbooks" className="app-header-brand">
            Airraid
          </Link>
          <span className="app-header-separator" aria-hidden="true">
            /
          </span>
          <span className="header-title">Operator</span>
        </nav>
        <nav className="admin-nav" aria-label="Operator">
          <NavLink to="/admin" end className="admin-nav-link">
            Overview
          </NavLink>
          <NavLink to="/admin/accounts" className="admin-nav-link">
            Accounts
          </NavLink>
          <NavLink to="/admin/playbooks" className="admin-nav-link">
            Playbooks
          </NavLink>
          <NavLink to="/admin/log" className="admin-nav-link">
            Log
          </NavLink>
        </nav>
      </header>
      <Routes>
        <Route element={<OperatorPage />}>
          <Route index element={<Overview />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="accounts/:id" element={<AccountDetail />} />
          <Route path="playbooks" element={<Playbooks />} />
          <Route path="playbooks/:id" element={<PlaybookDetail />} />
          <Route path="log" element={<Log />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AdminLockContext>
  );
}

// The operator's pages go by one name in the tab: nothing a coach wrote is shown on them, and a
// title would be the first place for it. Only they carry it: the page a visitor who is not an
// operator gets is the one of an unknown address, by its own name.
function OperatorPage() {
  useDocumentTitle("Operator");
  return <Outlet />;
}
