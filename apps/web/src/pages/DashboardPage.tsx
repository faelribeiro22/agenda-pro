import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function DashboardPage() {
  const { me, hasPermission } = useAuth();
  if (!me?.tenant) {
    return null;
  }

  const shortcuts = [
    {
      to: "/members",
      label: "Membros",
      description: "Convide e gerencie usuários do tenant",
      permission: "users.read" as const,
    },
    {
      to: "/roles",
      label: "Roles e permissões",
      description: "Defina o que cada papel pode fazer",
      permission: "roles.read" as const,
    },
    {
      to: "/settings",
      label: "Configurações",
      description: "Fuso horário, idioma e contato",
      permission: "settings.read" as const,
    },
    {
      to: "/audit",
      label: "Auditoria",
      description: "Acompanhe ações administrativas",
      permission: "audit.read" as const,
    },
  ].filter((item) => hasPermission(item.permission));

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Visão geral</span>
          <h1>Olá, {me.user.name || me.user.email}</h1>
          <p className="muted">
            Você está no tenant <strong>{me.tenant.name}</strong> ({me.tenant.slug}) com{" "}
            {me.permissions.length} permissão(ões) efetiva(s).
          </p>
        </div>
      </header>
      <section className="cards-grid">
        {shortcuts.map((item) => (
          <Link key={item.to} to={item.to} className="card link-card">
            <h2>{item.label}</h2>
            <p className="muted">{item.description}</p>
            <span className="link-arrow">Acessar →</span>
          </Link>
        ))}
      </section>
      {shortcuts.length === 0 && (
        <section className="card">
          <p className="muted">
            Seu usuário ainda não possui permissões atribuídas neste tenant. Solicite ao
            administrador.
          </p>
        </section>
      )}
    </div>
  );
}
