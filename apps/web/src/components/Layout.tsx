import { NavLink, Outlet, useNavigate } from "react-router-dom";
import type { PermissionKey } from "@agenda-pro/contracts";
import { useAuth } from "../auth/AuthContext";

const ADMIN_APP_URL = (import.meta.env.VITE_ADMIN_APP_URL ?? "http://localhost:5174").replace(
  /\/+$/,
  "",
);

interface NavItem {
  to: string;
  label: string;
  permission?: PermissionKey;
}

const NAV_ITEMS: Array<NavItem> = [
  { to: "/", label: "Início" },
  { to: "/members", label: "Membros", permission: "users.read" },
  { to: "/roles", label: "Roles e permissões", permission: "roles.read" },
  { to: "/audit", label: "Auditoria", permission: "audit.read" },
  { to: "/settings", label: "Configurações", permission: "settings.read" },
];

function SelectTenant() {
  const { me, tenants, chooseTenant, logout } = useAuth();
  return (
    <section className="card select-tenant">
      <h2>Selecione um tenant</h2>
      <p>Seu usuário possui vínculos ativos em mais de um tenant. Escolha qual deseja acessar.</p>
      <ul className="tenant-list">
        {tenants.map((tenant) => (
          <li key={tenant.id}>
            <button
              type="button"
              className="tenant-option"
              onClick={() => void chooseTenant(tenant.id)}
            >
              <strong>{tenant.name}</strong>
              <span>{tenant.slug}</span>
            </button>
          </li>
        ))}
      </ul>
      {tenants.length === 0 && (
        <p className="muted">
          Nenhum tenant ativo vinculado. Solicite um convite a um administrador.
        </p>
      )}
      <div className="row-actions">
        {me?.isPlatformOwner && (
          <a className="button secondary" href={`${ADMIN_APP_URL}/`}>
            Abrir painel administrativo
          </a>
        )}
        <button type="button" className="button ghost" onClick={() => void logout()}>
          Sair
        </button>
      </div>
    </section>
  );
}

export function Layout() {
  const { me, tenants, chooseTenant, logout, hasPermission, loading } = useAuth();
  const navigate = useNavigate();

  if (loading && !me) {
    return <p className="page-loading">Carregando sessão…</p>;
  }
  if (!me) {
    return null;
  }

  const items = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div>
            <strong>AgendaPro</strong>
            <small>Gestão de agendas</small>
          </div>
        </div>
        <nav aria-label="Navegação principal" className="nav">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          {me.isPlatformOwner && (
            <a className="nav-link" href={`${ADMIN_APP_URL}/`}>
              Painel da plataforma
            </a>
          )}
          <p className="user-meta">
            <strong>{me.user.name || me.user.email}</strong>
            <span>{me.user.email}</span>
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
            <span className="eyebrow">Tenant</span>
            <strong>{me.tenant?.name ?? "Nenhum tenant selecionado"}</strong>
          </div>
          {tenants.length > 1 && (
            <label className="tenant-switcher">
              <span>Trocar tenant</span>
              <select
                aria-label="Tenant ativo"
                value={me.tenant?.id ?? ""}
                onChange={(event) => {
                  if (event.target.value) {
                    void chooseTenant(event.target.value);
                  }
                }}
              >
                <option value="">Selecionar…</option>
                {tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        <main className="page">{me.tenant ? <Outlet /> : <SelectTenant />}</main>
      </div>
    </div>
  );
}
