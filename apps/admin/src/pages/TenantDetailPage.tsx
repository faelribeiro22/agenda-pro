import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { errorMessage, formatDateTime, TENANT_STATUS_LABEL } from "../lib/format";

interface TenantSettingsDto {
  timezone: string;
  locale: string;
  supportEmail: string | null;
  rbacVersion: number;
}

interface TenantDetail {
  id: string;
  slug: string;
  name: string;
  status: string;
  plan: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  suspendedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  settings: TenantSettingsDto;
  usage: {
    members: number;
    activeMembers: number;
    invitedMembers: number;
    inactiveMembers: number;
    roles: number;
    pendingInvitations: number;
  };
  members: Array<{
    id: string;
    email: string;
    name: string | null;
    status: string;
    roles: Array<{ id: string; name: string }>;
  }>;
}

export function TenantDetailPage() {
  const { id = "" } = useParams();
  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [plan, setPlan] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  const applyTenant = useCallback((data: TenantDetail) => {
    setTenant(data);
    setName(data.name);
    setSlug(data.slug);
    setPlan(data.plan);
    setContactName(data.contactName ?? "");
    setContactEmail(data.contactEmail ?? "");
    setContactPhone(data.contactPhone ?? "");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<TenantDetail>(`/api/v1/admin/tenants/${id}`);
      applyTenant(data);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setLoading(false);
    }
  }, [id, applyTenant]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const updated = await apiFetch<TenantDetail>(`/api/v1/admin/tenants/${id}`, {
        method: "PATCH",
        body: {
          name: name.trim(),
          slug: slug.trim(),
          plan: plan.trim(),
          contactName: contactName.trim() || null,
          contactEmail: contactEmail.trim() || null,
          contactPhone: contactPhone.trim() || null,
        },
      });
      applyTenant(updated);
      setSuccess("Dados do tenant atualizados.");
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setBusy(false);
    }
  }

  async function runStatusAction(action: "suspend" | "reactivate") {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/tenants/${id}/${action}`, { method: "POST" });
      setSuccess(
        action === "suspend" ? "Tenant suspenso e sessões revogadas." : "Tenant reativado.",
      );
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!tenant || !window.confirm(`Excluir (soft delete) o tenant "${tenant.name}"?`)) {
      return;
    }
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await apiFetch<void>(`/api/v1/admin/tenants/${id}`, { method: "DELETE" });
      setSuccess("Tenant excluído. Os dados permanecem para auditoria conforme a política.");
      await load();
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setBusy(false);
    }
  }

  if (loading && !tenant) {
    return <p className="muted">Carregando tenant…</p>;
  }
  if (!tenant) {
    return (
      <div className="stack">
        <p className="alert error" role="alert">
          {error ?? "Tenant não encontrado."}
        </p>
        <Link to="/">Voltar para tenants</Link>
      </div>
    );
  }

  const editable = tenant.status === "active";

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/" className="muted small">
            ← Tenants
          </Link>
          <span className="eyebrow">Tenant</span>
          <h1>{tenant.name}</h1>
          <p className="muted">
            <span className={`badge status-${tenant.status}`}>
              {TENANT_STATUS_LABEL[tenant.status] ?? tenant.status}
            </span>{" "}
            · {tenant.slug} · criado em {formatDateTime(tenant.createdAt)}
          </p>
        </div>
        <div className="row-actions">
          {tenant.status === "active" && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => void runStatusAction("suspend")}
            >
              Suspender
            </button>
          )}
          {tenant.status === "suspended" && (
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() => void runStatusAction("reactivate")}
            >
              Reativar
            </button>
          )}
          {tenant.status !== "deleted" && (
            <button
              type="button"
              className="button danger"
              disabled={busy}
              onClick={() => void handleDelete()}
            >
              Excluir
            </button>
          )}
        </div>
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

      <section className="cards-grid">
        <div className="card stat-card">
          <span className="eyebrow">Membros</span>
          <strong>{tenant.usage.members}</strong>
          <small className="muted">
            {tenant.usage.activeMembers} ativos · {tenant.usage.invitedMembers} convidados ·{" "}
            {tenant.usage.inactiveMembers} inativos
          </small>
        </div>
        <div className="card stat-card">
          <span className="eyebrow">Roles</span>
          <strong>{tenant.usage.roles}</strong>
          <small className="muted">Configurações de RBAC do tenant</small>
        </div>
        <div className="card stat-card">
          <span className="eyebrow">Convites pendentes</span>
          <strong>{tenant.usage.pendingInvitations}</strong>
          <small className="muted">Tokens de uso único válidos por 7 dias</small>
        </div>
        <div className="card stat-card">
          <span className="eyebrow">RBAC</span>
          <strong>v{tenant.settings.rbacVersion}</strong>
          <small className="muted">Versão incrementada a cada mutação de RBAC</small>
        </div>
      </section>

      <form className="card form-grid" onSubmit={handleUpdate}>
        <h2>Dados cadastrais</h2>
        <label>
          Nome
          <input
            required
            minLength={2}
            maxLength={120}
            disabled={!editable}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Slug
          <input
            required
            disabled={!editable}
            value={slug}
            onChange={(event) => setSlug(event.target.value.toLowerCase())}
          />
        </label>
        <label>
          Plano
          <input
            required
            maxLength={40}
            disabled={!editable}
            value={plan}
            onChange={(event) => setPlan(event.target.value)}
          />
        </label>
        <label>
          Contato
          <input
            maxLength={120}
            disabled={!editable}
            value={contactName}
            onChange={(event) => setContactName(event.target.value)}
          />
        </label>
        <label>
          E-mail de contato
          <input
            type="email"
            disabled={!editable}
            value={contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
          />
        </label>
        <label>
          Telefone
          <input
            maxLength={40}
            disabled={!editable}
            value={contactPhone}
            onChange={(event) => setContactPhone(event.target.value)}
          />
        </label>
        <div className="form-footer full-row">
          <span className="muted small">
            Configurações: {tenant.settings.timezone} · {tenant.settings.locale}
            {tenant.settings.supportEmail ? ` · ${tenant.settings.supportEmail}` : ""}
          </span>
          {editable && (
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? "Salvando…" : "Salvar alterações"}
            </button>
          )}
        </div>
        {!editable && (
          <p className="muted small full-row">
            Tenant {TENANT_STATUS_LABEL[tenant.status]?.toLowerCase() ?? tenant.status} não pode ser
            editado.
          </p>
        )}
      </form>

      <section className="card table-card">
        <h2 className="card-section-title">Membros do tenant</h2>
        <table>
          <thead>
            <tr>
              <th>Membro</th>
              <th>Status</th>
              <th>Roles</th>
            </tr>
          </thead>
          <tbody>
            {tenant.members.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.name || "—"}</strong>
                  <div className="muted small">{member.email}</div>
                </td>
                <td>
                  <span className={`badge status-${member.status}`}>{member.status}</span>
                </td>
                <td>
                  <div className="tag-list">
                    {member.roles.map((role) => (
                      <span key={role.id} className="tag">
                        {role.name}
                      </span>
                    ))}
                    {member.roles.length === 0 && <span className="muted small">—</span>}
                  </div>
                </td>
              </tr>
            ))}
            {tenant.members.length === 0 && (
              <tr>
                <td colSpan={3} className="empty-cell">
                  Nenhum membro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
