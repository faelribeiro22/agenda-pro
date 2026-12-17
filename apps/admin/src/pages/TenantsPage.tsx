import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Paginated } from "@agenda-pro/contracts";
import { apiFetch } from "../lib/api";
import { errorMessage, formatDateTime, TENANT_STATUS_LABEL } from "../lib/format";

interface TenantUsage {
  members: number;
  activeMembers: number;
  invitedMembers: number;
  inactiveMembers: number;
  roles: number;
  pendingInvitations: number;
}

interface TenantAdminView {
  id: string;
  slug: string;
  name: string;
  status: string;
  plan: string;
  contactEmail: string | null;
  usage: TenantUsage;
  createdAt: string;
}

interface CreatedTenantResponse {
  tenant: TenantAdminView;
  ownerInvitation: { id: string; email: string; expiresAt: string; inviteUrl: string };
}

export function TenantsPage() {
  const [data, setData] = useState<Paginated<TenantAdminView> | null>(null);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [plan, setPlan] = useState("free");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const pageSize = 10;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (query.trim()) {
        params.set("q", query.trim());
      }
      if (status) {
        params.set("status", status);
      }
      const result = await apiFetch<Paginated<TenantAdminView>>(
        `/api/v1/admin/tenants?${params.toString()}`,
      );
      setData(result);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setLoading(false);
    }
  }, [page, query, status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setInviteUrl(null);
    setCreating(true);
    try {
      const result = await apiFetch<CreatedTenantResponse>("/api/v1/admin/tenants", {
        method: "POST",
        body: {
          name: name.trim(),
          slug: slug.trim(),
          plan: plan.trim() || "free",
          ownerEmail: ownerEmail.trim(),
          ...(ownerName.trim() ? { ownerName: ownerName.trim() } : {}),
          ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        },
      });
      setName("");
      setSlug("");
      setPlan("free");
      setOwnerEmail("");
      setOwnerName("");
      setContactEmail("");
      setShowCreate(false);
      setInviteUrl(result.ownerInvitation.inviteUrl);
      setSuccess(
        `Tenant ${result.tenant.name} criado com convite para ${result.ownerInvitation.email}.`,
      );
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">Plataforma</span>
          <h1>Tenants</h1>
          <p className="muted">Crie, suspenda e acompanhe os tenants do AgendaPro.</p>
        </div>
        <button type="button" className="button primary" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? "Fechar" : "Novo tenant"}
        </button>
      </header>

      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="alert success" role="status">
          {success}
        </p>
      )}
      {inviteUrl && (
        <div className="alert info stack-sm">
          <strong>Convite do primeiro administrador (uso único)</strong>
          <input
            readOnly
            aria-label="Link do convite do owner"
            value={inviteUrl}
            onFocus={(event) => event.target.select()}
          />
          <small>
            O convite expira em 7 dias; reenvio pode ser feito pelo administrador do tenant.
          </small>
        </div>
      )}

      {showCreate && (
        <form className="card form-grid" onSubmit={handleCreate}>
          <h2>Criar tenant</h2>
          <label>
            Nome
            <input
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Slug
            <input
              required
              minLength={3}
              maxLength={40}
              pattern="[a-z0-9][a-z0-9-]*[a-z0-9]"
              title="Letras minúsculas, números e hífens"
              value={slug}
              onChange={(event) => setSlug(event.target.value.toLowerCase())}
            />
          </label>
          <label>
            Plano
            <input
              required
              maxLength={40}
              value={plan}
              onChange={(event) => setPlan(event.target.value)}
            />
          </label>
          <label>
            E-mail do proprietário do tenant
            <input
              type="email"
              required
              value={ownerEmail}
              onChange={(event) => setOwnerEmail(event.target.value)}
            />
          </label>
          <label>
            Nome do proprietário
            <input
              maxLength={120}
              value={ownerName}
              onChange={(event) => setOwnerName(event.target.value)}
            />
          </label>
          <label>
            E-mail de contato (opcional)
            <input
              type="email"
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
            />
          </label>
          <div className="form-footer full-row">
            <span className="muted small">
              O tenant nasce com roles de sistema e convite para o primeiro administrador.
            </span>
            <button type="submit" className="button primary" disabled={creating}>
              {creating ? "Criando…" : "Criar tenant"}
            </button>
          </div>
        </form>
      )}

      <div className="filters">
        <label>
          Buscar
          <input
            type="search"
            placeholder="Nome, slug ou contato"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos (exceto excluídos)</option>
            <option value="active">Ativo</option>
            <option value="suspended">Suspenso</option>
            <option value="deleted">Excluído</option>
          </select>
        </label>
      </div>

      <div className="card table-card">
        <table>
          <thead>
            <tr>
              <th>Tenant</th>
              <th>Status</th>
              <th>Plano</th>
              <th>Uso</th>
              <th>Criado em</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((tenant) => (
              <tr key={tenant.id}>
                <td>
                  <strong>{tenant.name}</strong>
                  <div className="muted small">{tenant.slug}</div>
                </td>
                <td>
                  <span className={`badge status-${tenant.status}`}>
                    {TENANT_STATUS_LABEL[tenant.status] ?? tenant.status}
                  </span>
                </td>
                <td>{tenant.plan}</td>
                <td className="small">
                  {tenant.usage.members} membro(s) · {tenant.usage.roles} role(s) ·{" "}
                  {tenant.usage.pendingInvitations} convite(s)
                </td>
                <td>{formatDateTime(tenant.createdAt)}</td>
                <td>
                  <Link className="button secondary small" to={`/tenants/${tenant.id}`}>
                    Detalhes
                  </Link>
                </td>
              </tr>
            ))}
            {!loading && data?.items.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-cell">
                  Nenhum tenant encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {loading && <p className="muted table-loading">Carregando…</p>}
      </div>

      {data && (
        <div className="pagination">
          <button
            type="button"
            className="button secondary"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Anterior
          </button>
          <span className="muted">
            Página {data.page} de {Math.max(1, data.totalPages)} · {data.total} tenant(s)
          </span>
          <button
            type="button"
            className="button secondary"
            disabled={data.page >= data.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </div>
  );
}
