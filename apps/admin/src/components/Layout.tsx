import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAdminAuth } from "../auth/AuthContext";

export function AdminLayout() {
  const { me, logout } = useAdminAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div>
            <strong>AgendaPro Admin</strong>
            <small>Plataforma</small>
          </div>
        </div>
        <nav aria-label="Navegação administrativa" className="nav">
          <NavLink
            to="/"
            end
            className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
          >
            Tenants
          </NavLink>
          <NavLink
            to="/audit"
            className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
          >
            Auditoria global
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <p className="user-meta">
            <strong>{me?.user.name || "Platform owner"}</strong>
            <span>{me?.user.email}</span>
          </p>
          <button
            type="button"
            className="button ghost full"
            onClick={() => void logout().then(() => navigate("/login"))}
          >
            Sair
          </button>
        </div>
      </aside>
      <div className="content">
        <header className="topbar">
          <div>
            <span className="eyebrow">Acesso restrito</span>
            <strong>Proprietário da plataforma</strong>
          </div>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
